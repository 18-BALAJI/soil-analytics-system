import { Suspense } from "react";
import AuthForm from "../components/AuthForm";

export default function VerifyOtpPage() {
  return <Suspense><AuthForm mode="verify" /></Suspense>;
}
