"""PyTorch CNN Foliar NPK Nutrient Deficiency Classifier & Grad-CAM Explainability.

Trains a ResNet-18 / EfficientNet-B0 transfer-learning classifier on curated
crop leaf imagery across 4 agronomic nutrient classes:
- Healthy
- Nitrogen Deficiency (N)
- Phosphorus Deficiency (P)
- Potassium Deficiency (K)

Sources curated in `data/labels/foliar_manifest.json`:
- DigiGreen/Crop_Disease_Images (CC-BY-4.0, India smallholder field imagery)
- andandandand/lettuce-npk-dataset (Foliar NPK deficiency dataset)
- herdifariz/coffee-deficiency (Foliar N/P/K nutrient deficiency imagery)

Crucially preserves natural leaf color (no Gray-World white balancing) because
leaf chlorosis (N yellowing), anthocyanin purpling (P), and marginal scorching
(K) are diagnostic colorimetric signals.
"""

from __future__ import annotations

import gc
import io
import json
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps

from backend.app.services.ml.cnn_soil_classifier import (
    IMAGENET_MEAN,
    IMAGENET_STD,
    _build_backbone,
    _build_inference_backbone,
    _load_torch,
    _load_torch_core,
    _make_transform,
    _pil_to_normalized_tensor,
    _run_cnn_subprocess,
    _target_conv_layer,
    _use_cnn_subprocess,
)

PROJECT_ROOT = Path(__file__).resolve().parents[4]
FOLIAR_MANIFEST_PATH = PROJECT_ROOT / "data" / "labels" / "foliar_manifest.json"
FOLIAR_ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "app" / "ml_artifacts" / "cnn_foliar"
FOLIAR_CHECKPOINT_FILENAME = "foliar_cnn_v1.pt"
FOLIAR_METADATA_FILENAME = "foliar_metadata.json"

FOLIAR_CLASSES = [
    "Healthy",
    "Nitrogen Deficiency (N)",
    "Phosphorus Deficiency (P)",
    "Potassium Deficiency (K)",
]
FOLIAR_NOT_TRAINED_STATUS = "NOT_TRAINED: NO_FOLIAR_CNN_CHECKPOINT"
FOLIAR_CNN_VERSION = "1.0.0"

FOLIAR_ADVISORY_MAP: dict[str, dict[str, str]] = {
    "Healthy": {
        "visual_symptoms": "Uniform chlorophyll green coloration without systemic chlorosis, purpling, or marginal necrosis.",
        "likely_nutrient_state": "Balanced foliar N, P, and K uptake.",
        "recommended_action": "Maintain current basal and split fertilization schedule; monitor crop canopy weekly.",
    },
    "Nitrogen Deficiency (N)": {
        "visual_symptoms": "Pale green to uniform yellow chlorosis, typically starting on older lower leaves.",
        "likely_nutrient_state": "Probable Nitrogen (N) insufficiency in root zone or poor N mineralization.",
        "recommended_action": "Apply split top-dressing of Urea (46-0-0) or Ammonium Nitrate calibrated to crop stage, or 1-2% foliar urea spray for rapid uptake. Confirm soil available N via lab test.",
    },
    "Phosphorus Deficiency (P)": {
        "visual_symptoms": "Dull dark-green foliage transitioning to reddish-purple/violet tints along veins or leaf undersides.",
        "likely_nutrient_state": "Probable Phosphorus (P) deficiency or rhizosphere P fixation at extreme soil pH.",
        "recommended_action": "Side-dress water-soluble phosphate such as DAP (18-46-0) or SSP near the active root zone, and check soil pH (optimal 6.0-7.2) to prevent P lockup.",
    },
    "Potassium Deficiency (K)": {
        "visual_symptoms": "Yellowing followed by brown scorching/necrosis along leaf tips and margins (older leaves first).",
        "likely_nutrient_state": "Probable Potassium (K) depletion limiting stomatal regulation and osmotic balance.",
        "recommended_action": "Apply Muriate of Potash (MOP / KCl 0-0-60) or Sulfate of Potash (SOP 0-0-50) by soil application or 1% KNO3 foliar spray, and confirm exchangeable K via soil test.",
    },
}


def _open_foliar_rgb(image_path: str | Path) -> Image.Image:
    """Open leaf image preserving diagnostic chlorosis/purpling/necrosis color balance."""
    with Image.open(image_path) as im:
        return ImageOps.exif_transpose(im).convert("RGB")


def _make_foliar_train_transform():
    _, _, _, transforms = _load_torch()
    return transforms.Compose(
        [
            transforms.RandomResizedCrop((224, 224), scale=(0.75, 1.0), ratio=(0.85, 1.15)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomVerticalFlip(p=0.35),
            transforms.RandomRotation(degrees=20),
            transforms.ColorJitter(brightness=0.12, contrast=0.12),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def load_foliar_splits(
    manifest_path: Path = FOLIAR_MANIFEST_PATH,
) -> dict[str, list[tuple[Path, int]]]:
    """Load stratified train/validation/test foliar image paths and class indices."""
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    splits: dict[str, list[tuple[Path, int]]] = {"train": [], "validation": [], "test": []}
    label_to_idx = {name: idx for idx, name in enumerate(FOLIAR_CLASSES)}

    for rec in data.get("records", []):
        if not rec.get("valid"):
            continue
        split_name = rec.get("split")
        label = rec.get("label")
        if split_name not in splits or label not in label_to_idx:
            continue
        img_path = PROJECT_ROOT / rec["filename"]
        if img_path.is_file():
            splits[split_name].append((img_path, label_to_idx[label]))

    return splits


def train_foliar_cnn_classifier(
    manifest_path: Path = FOLIAR_MANIFEST_PATH,
    artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR,
    backbone: str = "resnet18",
    epochs: int = 12,
    batch_size: int = 16,
    learning_rate: float = 2e-4,
    seed: int = 42,
    pretrained: bool = True,
) -> dict[str, Any]:
    """Train and evaluate the PyTorch CNN Foliar NPK Deficiency classifier."""
    from sklearn.metrics import (
        accuracy_score,
        balanced_accuracy_score,
        classification_report,
        confusion_matrix,
        f1_score,
    )

    torch, nn, _, _ = _load_torch()
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)

    splits = load_foliar_splits(manifest_path=manifest_path)
    if len(splits["train"]) < 16 or len(splits["test"]) < 4:
        meta = {
            "available": False,
            "status": FOLIAR_NOT_TRAINED_STATUS,
            "model_version": None,
            "reason": "Insufficient curated labelled foliar NPK images for CNN training.",
        }
        artifacts_dir.mkdir(parents=True, exist_ok=True)
        (artifacts_dir / FOLIAR_METADATA_FILENAME).write_text(json.dumps(meta, indent=2), encoding="utf-8")
        return meta

    train_tf = _make_foliar_train_transform()
    eval_tf = _make_transform()

    class FoliarDataset(torch.utils.data.Dataset):
        def __init__(self, items: list[tuple[Path, int]], transform):
            self.items = items
            self.transform = transform

        def __len__(self) -> int:
            return len(self.items)

        def __getitem__(self, idx: int):
            path, label = self.items[idx]
            img = _open_foliar_rgb(path)
            return self.transform(img), label

    train_ds = FoliarDataset(splits["train"], train_tf)
    val_ds = FoliarDataset(splits["validation"] or splits["test"], eval_tf)
    test_ds = FoliarDataset(splits["test"], eval_tf)

    train_loader = torch.utils.data.DataLoader(train_ds, batch_size=batch_size, shuffle=True)
    val_loader = torch.utils.data.DataLoader(val_ds, batch_size=batch_size, shuffle=False)
    test_loader = torch.utils.data.DataLoader(test_ds, batch_size=batch_size, shuffle=False)

    device = torch.device("cpu")
    model = _build_backbone(backbone=backbone, num_classes=len(FOLIAR_CLASSES), pretrained=pretrained).to(device)

    train_labels = [lbl for _, lbl in splits["train"]]
    counts = np.bincount(train_labels, minlength=len(FOLIAR_CLASSES)).astype(np.float32)
    weights_arr = np.where(counts > 0, counts.sum() / (len(FOLIAR_CLASSES) * np.maximum(counts, 1.0)), 1.0)
    criterion = nn.CrossEntropyLoss(weight=torch.tensor(weights_arr, dtype=torch.float32, device=device))
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1))

    best_val_f1 = -1.0
    best_epoch = 0
    best_state = None

    for epoch in range(epochs):
        model.train()
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            optimizer.step()
        scheduler.step()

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
            best_epoch = epoch + 1
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)

    model.eval()
    test_preds, test_true = [], []
    with torch.no_grad():
        for xb, yb in test_loader:
            out = model(xb.to(device))
            test_preds.extend(out.argmax(dim=1).cpu().tolist())
            test_true.extend(yb.tolist())

    majority_cls = int(np.bincount(train_labels, minlength=len(FOLIAR_CLASSES)).argmax())
    dummy_preds = [majority_cls] * len(test_true)

    report = classification_report(
        test_true,
        test_preds,
        labels=list(range(len(FOLIAR_CLASSES))),
        target_names=FOLIAR_CLASSES,
        output_dict=True,
        zero_division=0,
    )
    cm = confusion_matrix(test_true, test_preds, labels=list(range(len(FOLIAR_CLASSES))))

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "model_version": FOLIAR_CNN_VERSION,
            "backbone": backbone,
            "classes": FOLIAR_CLASSES,
            "state_dict": model.state_dict(),
        },
        artifacts_dir / FOLIAR_CHECKPOINT_FILENAME,
    )

    manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
    meta = {
        "available": True,
        "status": "TRAINED",
        "model_version": FOLIAR_CNN_VERSION,
        "backbone": backbone,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": seed,
        "epochs": epochs,
        "best_epoch": best_epoch,
        "dataset_source": "Multi-source Foliar NPK Deficiency Benchmark (DigiGreen CC-BY-4.0 + Lettuce-NPK + Coffee-Deficiency)",
        "source_counts": manifest_data.get("source_counts"),
        "class_counts": manifest_data.get("class_counts"),
        "classes": FOLIAR_CLASSES,
        "split_counts": {k: len(v) for k, v in splits.items()},
        "best_validation_macro_f1": round(best_val_f1, 4),
        "dummy_baseline": {
            "macro_f1": round(float(f1_score(test_true, dummy_preds, average="macro", zero_division=0)), 4),
            "accuracy": round(float(accuracy_score(test_true, dummy_preds)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(test_true, dummy_preds)), 4),
        },
        "test_metrics": {
            "accuracy": round(float(accuracy_score(test_true, test_preds)), 4),
            "macro_f1": round(float(f1_score(test_true, test_preds, average="macro", zero_division=0)), 4),
            "balanced_accuracy": round(float(balanced_accuracy_score(test_true, test_preds)), 4),
            "classification_report": report,
            "confusion_matrix": {"labels": FOLIAR_CLASSES, "matrix": cm.tolist()},
        },
    }
    (artifacts_dir / FOLIAR_METADATA_FILENAME).write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def get_foliar_cnn_status(artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR) -> dict[str, Any]:
    """Return deployment status and metrics of the Foliar NPK CNN classifier."""
    ckpt_path = artifacts_dir / FOLIAR_CHECKPOINT_FILENAME
    meta_path = artifacts_dir / FOLIAR_METADATA_FILENAME
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
    if not ckpt_path.is_file():
        return {
            "available": False,
            "status": meta.get("status", FOLIAR_NOT_TRAINED_STATUS),
            "model_version": None,
            "backbone": None,
            "classes": FOLIAR_CLASSES,
            "reason": meta.get("reason", "Foliar NPK CNN checkpoint has not been trained yet."),
        }
    return {
        "available": True,
        "status": meta.get("status", "TRAINED"),
        "model_version": meta.get("model_version", FOLIAR_CNN_VERSION),
        "backbone": meta.get("backbone", "resnet18"),
        "classes": meta.get("classes", FOLIAR_CLASSES),
        "trained_at": meta.get("trained_at"),
        "dataset_source": meta.get("dataset_source"),
        "split_counts": meta.get("split_counts"),
        "test_metrics": meta.get("test_metrics"),
    }


def _load_foliar_checkpoint(artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR):
    torch, _ = _load_torch_core()
    ckpt = torch.load(artifacts_dir / FOLIAR_CHECKPOINT_FILENAME, map_location="cpu", weights_only=True)
    backbone = ckpt.get("backbone", "resnet18")
    classes = ckpt.get("classes", FOLIAR_CLASSES)
    version = ckpt.get("model_version", FOLIAR_CNN_VERSION)
    model = _build_inference_backbone(backbone=backbone, num_classes=len(classes))
    model.load_state_dict(ckpt["state_dict"])
    del ckpt
    gc.collect()
    for param in model.parameters():
        param.requires_grad_(False)
    model.eval()
    return model, backbone, classes, version


def predict_foliar_cnn(
    image_path: str | Path,
    artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run Foliar NPK Deficiency CNN inference on a crop leaf image."""
    status = get_foliar_cnn_status(artifacts_dir=artifacts_dir)
    if not status["available"]:
        return {
            "available": False,
            "status": status["status"],
            "model_version": None,
            "prediction": None,
            "probabilities": None,
            "agronomic_guidance": None,
        }

    if _use_cnn_subprocess():
        return _run_cnn_subprocess("foliar_predict", image_path, artifacts_dir)

    torch, _ = _load_torch_core()
    model = None
    tensor = None
    try:
        model, backbone, classes, version = _load_foliar_checkpoint(artifacts_dir=artifacts_dir)
        rgb_img = _open_foliar_rgb(image_path)
        tensor = _pil_to_normalized_tensor(rgb_img).unsqueeze(0)

        with torch.no_grad():
            logits = model(tensor)
            probs = torch.softmax(logits, dim=1)[0].cpu().numpy()

        pred_idx = int(np.argmax(probs))
        pred_class = classes[pred_idx]
        return {
            "available": True,
            "status": "TRAINED",
            "model_version": version,
            "backbone": backbone,
            "prediction": pred_class,
            "confidence": round(float(probs[pred_idx]), 4),
            "probabilities": {cls: round(float(p), 4) for cls, p in zip(classes, probs)},
            "agronomic_guidance": FOLIAR_ADVISORY_MAP.get(pred_class),
        }
    finally:
        del model, tensor
        gc.collect()


def predict_and_gradcam_foliar_cnn(
    image_path: str | Path,
    artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run foliar NPK CNN inference and Grad-CAM overlay in a single model load."""
    status = get_foliar_cnn_status(artifacts_dir=artifacts_dir)
    if not status["available"]:
        return {
            "prediction": {
                "available": False,
                "status": status["status"],
                "model_version": None,
                "prediction": None,
                "probabilities": None,
                "agronomic_guidance": None,
            },
            "gradcam": {
                "available": False,
                "method": "unavailable",
                "png_bytes": None,
                "predicted_class": None,
            },
        }

    if _use_cnn_subprocess():
        return _run_cnn_subprocess("foliar_both", image_path, artifacts_dir)

    torch, _ = _load_torch_core()
    model = None
    tensor = None
    h_fwd = None
    try:
        model, backbone, classes, version = _load_foliar_checkpoint(artifacts_dir=artifacts_dir)
        target_layer = _target_conv_layer(model, backbone)

        activations: list[Any] = []

        def fwd_hook(_module, _inp, output):
            act_tensor = output.detach().requires_grad_(True)
            activations.append(act_tensor)
            return act_tensor

        h_fwd = target_layer.register_forward_hook(fwd_hook)

        rgb_img = _open_foliar_rgb(image_path)
        tensor = _pil_to_normalized_tensor(rgb_img).unsqueeze(0)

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

        base_bgr = cv2.cvtColor(np.array(rgb_img.resize((224, 224))), cv2.COLOR_RGB2BGR)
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
                "agronomic_guidance": FOLIAR_ADVISORY_MAP.get(pred_class),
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


def generate_foliar_gradcam_overlay(
    image_path: str | Path,
    artifacts_dir: Path = FOLIAR_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Generate a PyTorch Grad-CAM heatmap PNG overlay for predicted foliar deficiency."""
    return predict_and_gradcam_foliar_cnn(image_path, artifacts_dir=artifacts_dir)["gradcam"]
