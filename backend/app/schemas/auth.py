from __future__ import annotations
"""
Auth schemas — login, register, token.
"""

from typing import Optional
from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    full_name: str
    email: str
    password: str
    employee_code: Optional[str] = None
    department: Optional[str] = None
    role: Optional[str] = None
    access_role: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    employee_id: str
    full_name: str
