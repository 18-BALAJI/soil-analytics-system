import re

from pydantic import BaseModel, Field, field_validator, model_validator

from backend.app.core.security import password_meets_minimum


class IdentifierInput(BaseModel):
    identifier: str = Field(min_length=3, max_length=320)


class SendOtpInput(IdentifierInput):
    purpose: str = Field(pattern="^(register|login|password_reset)$")


class RegisterInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str | None = Field(default=None, max_length=320)
    phone_number: str | None = Field(default=None, max_length=20)
    password: str = Field(min_length=5, max_length=128)
    terms_accepted: bool

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Enter your full name.")
        return cleaned

    @model_validator(mode="after")
    def validate_registration(self):
        if bool(self.email) == bool(self.phone_number):
            raise ValueError("Provide exactly one email address or mobile number.")
        if not self.terms_accepted:
            raise ValueError("You must accept the terms and conditions.")
        if self.email:
            self.email = self.email.strip().casefold()
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", self.email):
                raise ValueError("Enter a valid email address.")
        if not password_meets_minimum(self.password):
            raise ValueError("Password must be at least 5 characters.")
        return self


class OtpVerifyInput(BaseModel):
    identifier: str = Field(min_length=3, max_length=320)
    code: str = Field(pattern=r"^\d{6}$")
    purpose: str = Field(pattern=r"^(register|login)$")


class LoginInput(IdentifierInput):
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class PasswordResetInput(BaseModel):
    identifier: str = Field(min_length=3, max_length=320)
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=5, max_length=128)

    @model_validator(mode="after")
    def strong_password(self):
        if not password_meets_minimum(self.new_password):
            raise ValueError("Password must be at least 5 characters.")
        return self
