"""PyTorch CNN Soil Texture / Particle-Size Classifier & Grad-CAM Explainability.

Trains a ResNet-18 (or EfficientNet-B0) transfer-learning classifier on curated
close-range soil imagery labeled from genuine laboratory sieve/sedimentation
particle-size distribution (PSD) CSVs under ISO 14688 / ASTM D2487 thresholds:
- Fine-Grained (Silt/Clay): fines < 0.063 mm >= 50%
- Medium-Grained (Sand/Loam): fines < 50% and pass < 2.0 mm >= 50%
- Coarse-Grained (Gravelly): pass < 2.0 mm < 50%

Enforces sample-grouped splits from `dataset_manifest.json`, applies
`augment_training_image(..., is_training=True)` strictly to training samples,
and generates genuine PyTorch Grad-CAM visual heatmaps on the final conv block.
"""

from __future__ import annotations

import base64
import csv
import gc
import io
import json
import os
import random
import subprocess
import sys
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image

from backend.app.services.image_processing import (
    augment_training_image,
    color_correct_soil_image,
)

PROJECT_ROOT = Path(__file__).resolve().parents[4]
MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "dataset_manifest.json"
TEXTURE_SUPPLEMENT_MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "soil_texture_manifest.json"
CNN_ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "app" / "ml_artifacts" / "cnn_soil"
CHECKPOINT_FILENAME = "soil_cnn_v1.pt"
CNN_METADATA_FILENAME = "cnn_metadata.json"

PSD_CLASSES = [
    "Fine-Grained (Silt/Clay)",
    "Medium-Grained (Sand/Loam)",
    "Coarse-Grained (Gravelly)",
]
CNN_NOT_TRAINED_STATUS = "NOT_TRAINED: NO_CNN_CHECKPOINT"
CNN_VERSION = "1.0.0"

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]


def classify_psd_csv(csv_path: Path) -> str | None:
    """Derive physical soil grading class directly from measured sieve/sedimentation CSV."""
    if not csv_path.is_file():
        return None
    with csv_path.open("r", encoding="utf-8-sig") as fh:
        pts = sorted(
            [
                (float(row["diam"]), float(row["finer"]))
                for row in csv.DictReader(fh)
                if row.get("diam") and row.get("finer")
            ]
        )
    if not pts:
        return None
    fines = next((fin for diam, fin in pts if diam >= 0.05), pts[0][1])
    pass_2mm = next((fin for diam, fin in pts if diam >= 1.9), pts[-1][1])
    if fines >= 50.0:
        return PSD_CLASSES[0]
    if pass_2mm >= 50.0:
        return PSD_CLASSES[1]
    return PSD_CLASSES[2]


_TORCH_THREADS_CONFIGURED = False
_CNN_SUBPROCESS_LOCK = threading.Lock()


def _use_cnn_subprocess() -> bool:
    return os.environ.get("SOILSENSE_CNN_SUBPROCESS", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def _run_cnn_subprocess(
    task: str,
    image_path: str | Path,
    artifacts_dir: Path,
) -> dict[str, Any]:
    cmd = [
        sys.executable,
        "-m",
        "backend.app.services.ml._cnn_worker",
        "--task",
        task,
        "--image",
        str(image_path),
        "--artifacts",
        str(artifacts_dir),
    ]
    child_env = os.environ.copy()
    child_env["SOILSENSE_CNN_SUBPROCESS"] = "0"
    with _CNN_SUBPROCESS_LOCK:
        proc = subprocess.run(
            cmd,
            cwd=str(PROJECT_ROOT),
            env=child_env,
            capture_output=True,
            text=True,
            check=True,
            timeout=90,
        )
    lines = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
    if not lines:
        raise RuntimeError(f"CNN worker produced empty output for task={task}")
    payload = json.loads(lines[-1])
    if "png_b64" in payload:
        b64 = payload.pop("png_b64")
        payload["png_bytes"] = base64.b64decode(b64) if b64 else None
    if isinstance(payload.get("gradcam"), dict) and "png_b64" in payload["gradcam"]:
        b64 = payload["gradcam"].pop("png_b64")
        payload["gradcam"]["png_bytes"] = base64.b64decode(b64) if b64 else None
    return payload


def _load_torch_core():
    global _TORCH_THREADS_CONFIGURED
    import torch
    import torch.nn as nn

    if not _TORCH_THREADS_CONFIGURED:
        try:
            torch.set_num_threads(1)
        except Exception:
            pass
        try:
            torch.set_num_interop_threads(1)
        except Exception:
            pass
        _TORCH_THREADS_CONFIGURED = True
    return torch, nn


def _load_torch():
    torch, nn = _load_torch_core()
    from torchvision import models, transforms

    return torch, nn, models, transforms


def _build_resnet18_inference(num_classes: int):
    _, nn = _load_torch_core()

    class _BasicBlock(nn.Module):
        def __init__(self, in_c: int, out_c: int, stride: int = 1, downsample=None):
            super().__init__()
            self.conv1 = nn.Conv2d(in_c, out_c, 3, stride=stride, padding=1, bias=False)
            self.bn1 = nn.BatchNorm2d(out_c)
            self.relu = nn.ReLU(inplace=True)
            self.conv2 = nn.Conv2d(out_c, out_c, 3, stride=1, padding=1, bias=False)
            self.bn2 = nn.BatchNorm2d(out_c)
            self.downsample = downsample

        def forward(self, x):
            identity = self.downsample(x) if self.downsample is not None else x
            out = self.relu(self.bn1(self.conv1(x)))
            out = self.bn2(self.conv2(out))
            return self.relu(out + identity)

    class _ResNet18(nn.Module):
        def __init__(self, n_cls: int):
            super().__init__()
            self.conv1 = nn.Conv2d(3, 64, kernel_size=7, stride=2, padding=3, bias=False)
            self.bn1 = nn.BatchNorm2d(64)
            self.relu = nn.ReLU(inplace=True)
            self.maxpool = nn.MaxPool2d(kernel_size=3, stride=2, padding=1)
            self.inplanes = 64
            self.layer1 = self._make_layer(64, 2, 1)
            self.layer2 = self._make_layer(128, 2, 2)
            self.layer3 = self._make_layer(256, 2, 2)
            self.layer4 = self._make_layer(512, 2, 2)
            self.avgpool = nn.AdaptiveAvgPool2d((1, 1))
            self.fc = nn.Linear(512, n_cls)

        def _make_layer(self, planes: int, blocks: int, stride: int):
            ds = None
            if stride != 1 or self.inplanes != planes:
                ds = nn.Sequential(
                    nn.Conv2d(self.inplanes, planes, 1, stride=stride, bias=False),
                    nn.BatchNorm2d(planes),
                )
            layers = [_BasicBlock(self.inplanes, planes, stride, ds)]
            self.inplanes = planes
            for _ in range(1, blocks):
                layers.append(_BasicBlock(self.inplanes, planes))
            return nn.Sequential(*layers)

        def forward(self, x):
            x = self.maxpool(self.relu(self.bn1(self.conv1(x))))
            x = self.layer4(self.layer3(self.layer2(self.layer1(x))))
            x = self.avgpool(x).flatten(1)
            return self.fc(x)

    return _ResNet18(num_classes)


def _build_inference_backbone(backbone: str, num_classes: int):
    if backbone == "resnet18":
        return _build_resnet18_inference(num_classes)
    return _build_backbone(backbone=backbone, num_classes=num_classes, pretrained=False)


def _pil_to_normalized_tensor(pil_img: Image.Image):
    torch, _ = _load_torch_core()
    resized = pil_img.resize((224, 224), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    mean = np.array(IMAGENET_MEAN, dtype=np.float32)
    std = np.array(IMAGENET_STD, dtype=np.float32)
    arr = (arr - mean) / std
    return torch.from_numpy(np.ascontiguousarray(arr.transpose(2, 0, 1)))


def _build_backbone(backbone: str, num_classes: int, pretrained: bool = True):
    torch, nn, models, _ = _load_torch()
    if backbone == "efficientnet_b0":
        weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained else None
        try:
            model = models.efficientnet_b0(weights=weights)
        except Exception:
            model = models.efficientnet_b0(weights=None)
        in_features = model.classifier[1].in_features
        model.classifier[1] = nn.Linear(in_features, num_classes)
        return model

    weights = models.ResNet18_Weights.DEFAULT if pretrained else None
    try:
        model = models.resnet18(weights=weights)
    except Exception:
        model = models.resnet18(weights=None)
    in_features = model.fc.in_features
    model.fc = nn.Linear(in_features, num_classes)
    return model


def _target_conv_layer(model, backbone: str):
    if backbone == "efficientnet_b0":
        return model.features[-1]
    return model.layer4[-1]


def _make_transform():
    _, _, _, transforms = _load_torch()
    return transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def load_curated_psd_splits(
    manifest_path: Path = MANIFEST_PATH,
    supplement_manifest_path: Path | None = TEXTURE_SUPPLEMENT_MANIFEST_PATH,
) -> dict[str, list[tuple[Path, int]]]:
    """Load sample-grouped train/validation/test image paths and integer PSD labels.

    Combines Zenodo 14725633 (PSD CSV curves) with curated open-license clay/silt/sand/gravel
    imagery in `soil_texture_manifest.json` when available, preserving disjoint splits.
    """
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    splits: dict[str, list[tuple[Path, int]]] = {"train": [], "validation": [], "test": []}
    label_to_idx = {name: idx for idx, name in enumerate(PSD_CLASSES)}
    seen_paths: set[Path] = set()

    for rec in data.get("records", []):
        if not rec.get("valid") or not rec.get("psd_csv"):
            continue
        split_name = rec.get("split")
        if split_name not in splits:
            continue
        img_path = PROJECT_ROOT / rec["filename"]
        csv_path = PROJECT_ROOT / rec["psd_csv"]
        cls_name = classify_psd_csv(csv_path)
        if cls_name and img_path.is_file() and img_path not in seen_paths:
            splits[split_name].append((img_path, label_to_idx[cls_name]))
            seen_paths.add(img_path)

    if supplement_manifest_path is not None and supplement_manifest_path.is_file():
        supp = json.loads(supplement_manifest_path.read_text(encoding="utf-8"))
        for rec in supp.get("records", []):
            if not rec.get("valid"):
                continue
            split_name = rec.get("split")
            cls_name = rec.get("label")
            if split_name not in splits or cls_name not in label_to_idx:
                continue
            img_path = PROJECT_ROOT / rec["filename"]
            if img_path.is_file() and img_path not in seen_paths:
                splits[split_name].append((img_path, label_to_idx[cls_name]))
                seen_paths.add(img_path)

    return splits


def train_cnn_soil_classifier(
    manifest_path: Path = MANIFEST_PATH,
    supplement_manifest_path: Path | None = TEXTURE_SUPPLEMENT_MANIFEST_PATH,
    artifacts_dir: Path = CNN_ARTIFACTS_DIR,
    backbone: str = "resnet18",
    epochs: int = 15,
    batch_size: int = 16,
    learning_rate: float = 2e-4,
    seed: int = 42,
    pretrained: bool = True,
) -> dict[str, Any]:
    """Train and evaluate the PyTorch CNN soil PSD classifier on curated real imagery."""
    from sklearn.metrics import (
        balanced_accuracy_score,
        classification_report,
        confusion_matrix,
        f1_score,
    )

    torch, nn, _, _ = _load_torch()
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)

    splits = load_curated_psd_splits(
        manifest_path=manifest_path,
        supplement_manifest_path=supplement_manifest_path,
    )
    if len(splits["train"]) < 10 or len(splits["test"]) < 3:
        meta = {
            "available": False,
            "status": CNN_NOT_TRAINED_STATUS,
            "model_version": None,
            "reason": "Insufficient curated labelled soil images for CNN training.",
        }
        artifacts_dir.mkdir(parents=True, exist_ok=True)
        (artifacts_dir / CNN_METADATA_FILENAME).write_text(json.dumps(meta, indent=2), encoding="utf-8")
        return meta

    transform = _make_transform()

    class SoilImageDataset(torch.utils.data.Dataset):
        def __init__(self, items: list[tuple[Path, int]], is_training: bool, base_seed: int):
            self.items = items
            self.is_training = is_training
            self.base_seed = base_seed
            self.epoch = 0

        def __len__(self) -> int:
            return len(self.items)

        def __getitem__(self, idx: int):
            path, label = self.items[idx]
            with Image.open(path) as im:
                corrected, _ = color_correct_soil_image(im.convert("RGB"))
            if self.is_training:
                corrected = augment_training_image(
                    corrected,
                    seed=self.base_seed + self.epoch * 1000 + idx,
                    is_training=True,
                )
            return transform(corrected), label

    train_ds = SoilImageDataset(splits["train"], is_training=True, base_seed=seed)
    val_ds = SoilImageDataset(splits["validation"] or splits["test"], is_training=False, base_seed=seed)
    test_ds = SoilImageDataset(splits["test"], is_training=False, base_seed=seed)

    val_loader = torch.utils.data.DataLoader(val_ds, batch_size=batch_size, shuffle=False)
    test_loader = torch.utils.data.DataLoader(test_ds, batch_size=batch_size, shuffle=False)

    device = torch.device("cpu")
    model = _build_backbone(backbone=backbone, num_classes=len(PSD_CLASSES), pretrained=pretrained).to(device)

    # Class-weighted sampler + weighted cross-entropy + cosine schedule for Fine-Grained recall
    train_labels = [lbl for _, lbl in splits["train"]]
    counts = np.bincount(train_labels, minlength=len(PSD_CLASSES)).astype(np.float32)
    sample_weights = [float(1.0 / max(counts[lbl], 1.0)) for lbl in train_labels]
    sampler = torch.utils.data.WeightedRandomSampler(
        sample_weights, num_samples=len(train_labels), replacement=True
    )
    train_loader = torch.utils.data.DataLoader(train_ds, batch_size=batch_size, sampler=sampler)

    weights_arr = np.where(counts > 0, counts.sum() / (len(PSD_CLASSES) * np.maximum(counts, 1.0)), 1.0)
    criterion = nn.CrossEntropyLoss(weight=torch.tensor(weights_arr, dtype=torch.float32, device=device))
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1))

    best_val_f1 = -1.0
    best_state = None

    for epoch in range(epochs):
        train_ds.epoch = epoch
        model.train()
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            optimizer.step()
        scheduler.step()

        # Validation evaluation (un-augmented)
        model.eval()
        val_preds, val_true = [], []
        with torch.no_grad():
            for xb, yb in val_loader:
                out = model(xb.to(device))
                val_preds.extend(out.argmax(dim=1).cpu().tolist())
                val_true.extend(yb.tolist())
        val_f1 = float(f1_score(val_true, val_preds, average="macro", zero_division=0))
        if val_f1 >= best_val_f1:
            best_val_f1 = val_f1
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)

    # Final held-out sample-grouped test evaluation
    model.eval()
    test_preds, test_true = [], []
    with torch.no_grad():
        for xb, yb in test_loader:
            out = model(xb.to(device))
            test_preds.extend(out.argmax(dim=1).cpu().tolist())
            test_true.extend(yb.tolist())

    majority_cls = int(np.bincount(train_labels, minlength=len(PSD_CLASSES)).argmax())
    dummy_preds = [majority_cls] * len(test_true)

    report = classification_report(
        test_true,
        test_preds,
        labels=list(range(len(PSD_CLASSES))),
        target_names=PSD_CLASSES,
        output_dict=True,
        zero_division=0,
    )
    cm = confusion_matrix(test_true, test_preds, labels=list(range(len(PSD_CLASSES))))

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "model_version": CNN_VERSION,
            "backbone": backbone,
            "classes": PSD_CLASSES,
            "state_dict": model.state_dict(),
        },
        artifacts_dir / CHECKPOINT_FILENAME,
    )

    meta = {
        "available": True,
        "status": "TRAINED",
        "model_version": CNN_VERSION,
        "backbone": backbone,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": seed,
        "epochs": epochs,
        "dataset_source": (
            "Multi-Source ISO 14688 Soil Benchmark (Zenodo 14725633 + Zenodo 13322242 INSA + Zenodo 20404766)"
            if supplement_manifest_path is not None and supplement_manifest_path.is_file()
            else "Zenodo 14725633 (Close range soil images + PSD CSVs)"
        ),
        "dataset_doi": "10.5281/zenodo.14725633",
        "dataset_license": "CC-BY-4.0",
        "classes": PSD_CLASSES,
        "split_counts": {k: len(v) for k, v in splits.items()},
        "best_validation_macro_f1": round(best_val_f1, 4),
        "dummy_baseline": {
            "macro_f1": round(float(f1_score(test_true, dummy_preds, average="macro", zero_division=0)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(test_true, dummy_preds)), 4),
        },
        "test_metrics": {
            "macro_f1": round(float(f1_score(test_true, test_preds, average="macro", zero_division=0)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(test_true, test_preds)), 4),
            "classification_report": report,
            "confusion_matrix": {"labels": PSD_CLASSES, "matrix": cm.tolist()},
        },
    }
    (artifacts_dir / CNN_METADATA_FILENAME).write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def get_cnn_status(artifacts_dir: Path = CNN_ARTIFACTS_DIR) -> dict[str, Any]:
    ckpt_path = artifacts_dir / CHECKPOINT_FILENAME
    meta_path = artifacts_dir / CNN_METADATA_FILENAME
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
    if not ckpt_path.is_file():
        return {
            "available": False,
            "status": meta.get("status", CNN_NOT_TRAINED_STATUS),
            "model_version": None,
            "backbone": None,
            "classes": PSD_CLASSES,
            "reason": meta.get("reason", "CNN checkpoint has not been trained yet."),
        }
    return {
        "available": True,
        "status": meta.get("status", "TRAINED"),
        "model_version": meta.get("model_version", CNN_VERSION),
        "backbone": meta.get("backbone", "resnet18"),
        "classes": meta.get("classes", PSD_CLASSES),
        "trained_at": meta.get("trained_at"),
        "dataset_source": meta.get("dataset_source"),
        "test_metrics": meta.get("test_metrics"),
    }


def _load_checkpoint_model(artifacts_dir: Path = CNN_ARTIFACTS_DIR):
    torch, _ = _load_torch_core()
    ckpt = torch.load(artifacts_dir / CHECKPOINT_FILENAME, map_location="cpu", weights_only=True)
    backbone = ckpt.get("backbone", "resnet18")
    classes = ckpt.get("classes", PSD_CLASSES)
    version = ckpt.get("model_version", CNN_VERSION)
    model = _build_inference_backbone(backbone=backbone, num_classes=len(classes))
    model.load_state_dict(ckpt["state_dict"])
    del ckpt
    gc.collect()
    for param in model.parameters():
        param.requires_grad_(False)
    model.eval()
    return model, backbone, classes, version


def predict_soil_cnn(
    image_path: str | Path,
    artifacts_dir: Path = CNN_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run CNN inference on a soil image to classify physical particle-size grading."""
    status = get_cnn_status(artifacts_dir=artifacts_dir)
    if not status["available"]:
        return {
            "available": False,
            "status": status["status"],
            "model_version": None,
            "prediction": None,
            "probabilities": None,
        }

    if _use_cnn_subprocess():
        return _run_cnn_subprocess("soil_predict", image_path, artifacts_dir)

    torch, _ = _load_torch_core()
    model = None
    tensor = None
    try:
        model, backbone, classes, version = _load_checkpoint_model(artifacts_dir=artifacts_dir)
        with Image.open(image_path) as im:
            corrected, _ = color_correct_soil_image(im.convert("RGB"))
        tensor = _pil_to_normalized_tensor(corrected).unsqueeze(0)

        with torch.no_grad():
            logits = model(tensor)
            probs = torch.softmax(logits, dim=1)[0].cpu().numpy()

        pred_idx = int(np.argmax(probs))
        return {
            "available": True,
            "status": "TRAINED",
            "model_version": version,
            "backbone": backbone,
            "prediction": classes[pred_idx],
            "confidence": round(float(probs[pred_idx]), 4),
            "probabilities": {cls: round(float(p), 4) for cls, p in zip(classes, probs)},
        }
    finally:
        del model, tensor
        gc.collect()


def predict_and_gradcam_soil_cnn(
    image_path: str | Path,
    artifacts_dir: Path = CNN_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run soil CNN classification and Grad-CAM overlay in a single model load."""
    status = get_cnn_status(artifacts_dir=artifacts_dir)
    if not status["available"]:
        return {
            "prediction": {
                "available": False,
                "status": status["status"],
                "model_version": None,
                "prediction": None,
                "probabilities": None,
            },
            "gradcam": {
                "available": False,
                "method": "unavailable",
                "png_bytes": None,
                "predicted_class": None,
            },
        }

    if _use_cnn_subprocess():
        return _run_cnn_subprocess("soil_both", image_path, artifacts_dir)

    torch, _ = _load_torch_core()
    model = None
    tensor = None
    h_fwd = None
    try:
        model, backbone, classes, version = _load_checkpoint_model(artifacts_dir=artifacts_dir)
        target_layer = _target_conv_layer(model, backbone)

        activations: list[Any] = []

        def fwd_hook(_module, _inp, output):
            act_tensor = output.detach().requires_grad_(True)
            activations.append(act_tensor)
            return act_tensor

        h_fwd = target_layer.register_forward_hook(fwd_hook)

        with Image.open(image_path) as im:
            corrected, _ = color_correct_soil_image(im.convert("RGB"))
        tensor = _pil_to_normalized_tensor(corrected).unsqueeze(0)

        with torch.enable_grad():
            logits = model(tensor)
            probs = torch.softmax(logits.detach(), dim=1)[0]
            pred_idx = int(torch.argmax(probs).item())
            act = activations[0]
            grad = torch.autograd.grad(logits[0, pred_idx], act)[0]

        probs_np = probs.cpu().numpy()
        act0 = act.detach()[0]
        grad0 = grad.detach()[0]
        weights = grad0.mean(dim=(1, 2))

        cam = torch.relu((weights[:, None, None] * act0).sum(dim=0)).cpu().numpy()
        if cam.max() > 0:
            cam = cam / cam.max()

        cam_resized = cv2.resize(cam, (224, 224), interpolation=cv2.INTER_CUBIC)
        heat_u8 = np.clip(cam_resized * 255.0, 0, 255).astype(np.uint8)
        colormap = cv2.applyColorMap(heat_u8, cv2.COLORMAP_JET)

        base_bgr = cv2.cvtColor(np.array(corrected.resize((224, 224))), cv2.COLOR_RGB2BGR)
        overlay = cv2.addWeighted(base_bgr, 0.58, colormap, 0.42, 0)
        overlay_rgb = cv2.cvtColor(overlay, cv2.COLOR_BGR2RGB)

        buf = io.BytesIO()
        Image.fromarray(overlay_rgb).save(buf, format="PNG")
        pred_class = classes[pred_idx]
        conf = round(float(probs_np[pred_idx]), 4)
        return {
            "prediction": {
                "available": True,
                "status": "TRAINED",
                "model_version": version,
                "backbone": backbone,
                "prediction": pred_class,
                "confidence": conf,
                "probabilities": {cls: round(float(p), 4) for cls, p in zip(classes, probs_np)},
            },
            "gradcam": {
                "available": True,
                "method": "pytorch_grad_cam",
                "model_version": version,
                "backbone": backbone,
                "predicted_class": pred_class,
                "confidence": conf,
                "png_bytes": buf.getvalue(),
            },
        }
    finally:
        if h_fwd is not None:
            h_fwd.remove()
        del model, tensor
        gc.collect()


def generate_gradcam_overlay(
    image_path: str | Path,
    artifacts_dir: Path = CNN_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Generate a genuine PyTorch Grad-CAM heatmap PNG overlay for the predicted soil class."""
    return predict_and_gradcam_soil_cnn(image_path, artifacts_dir=artifacts_dir)["gradcam"]
