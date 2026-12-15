from __future__ import annotations

"""
Admin Settings & Master Catalog API Router.
"""

from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.services import admin_settings

router = APIRouter(
    prefix="/api/admin/settings",
    tags=["Admin Settings"],
)


class NamePayload(BaseModel):
    name: str
    category: Optional[str] = "Technical"
    family: Optional[str] = "General"


class ProjectTypePayload(BaseModel):
    name: str


class RoleCreatePayload(BaseModel):
    title: str
    dept: str
    req: List[str] = []
    color: Optional[str] = None


class RoleUpdatePayload(BaseModel):
    title: Optional[str] = None
    dept: Optional[str] = None
    req: Optional[List[str]] = None
    color: Optional[str] = None


class IntegrationCreatePayload(BaseModel):
    name: str
    type: str
    status: str = "connected"
    color: Optional[str] = None


class IntegrationPatchPayload(BaseModel):
    status: Optional[str] = None


class HorizonCreatePayload(BaseModel):
    label: str
    start_fy: str = "FY26"
    end_fy: str = "FY28"
    years: int = 3


@router.get("")
def get_admin_settings():
    """Return full master configuration catalogs (skills, project_types, roles, integrations, planning_horizons)."""
    return admin_settings.get_all_settings()


@router.post("/skills", status_code=status.HTTP_201_CREATED)
def add_skill(payload: NamePayload):
    try:
        return admin_settings.add_skill(
            payload.name,
            category=payload.category or "Technical",
            family=payload.family or "General",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/skills")
def delete_skill(name: str = Query(..., description="Skill name to delete")):
    try:
        return admin_settings.delete_skill(name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/project-types", status_code=status.HTTP_201_CREATED)
def add_project_type(payload: ProjectTypePayload):
    try:
        return admin_settings.add_project_type(payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/project-types")
def delete_project_type(name: str = Query(..., description="Project type name to delete")):
    try:
        return admin_settings.delete_project_type(name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/roles", status_code=status.HTTP_201_CREATED)
def create_role(payload: RoleCreatePayload):
    try:
        return admin_settings.create_role(
            payload.title,
            payload.dept,
            req=payload.req,
            color=payload.color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/roles/{role_id}")
def update_role(role_id: str, payload: RoleUpdatePayload):
    try:
        return admin_settings.update_role(
            role_id,
            title=payload.title,
            dept=payload.dept,
            req=payload.req,
            color=payload.color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/roles/{role_id}")
def delete_role(role_id: str):
    try:
        return admin_settings.delete_role(role_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/integrations", status_code=status.HTTP_201_CREATED)
def add_integration(payload: IntegrationCreatePayload):
    try:
        return admin_settings.add_integration(
            payload.name,
            payload.type,
            status=payload.status,
            color=payload.color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.patch("/integrations/{integration_id}")
def toggle_integration(integration_id: str, payload: Optional[IntegrationPatchPayload] = None):
    try:
        return admin_settings.toggle_integration(
            integration_id,
            status=payload.status if payload else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("/integrations/{integration_id}")
def delete_integration(integration_id: str):
    try:
        return admin_settings.delete_integration(integration_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/horizons", status_code=status.HTTP_201_CREATED)
def add_horizon(payload: HorizonCreatePayload):
    try:
        return admin_settings.add_horizon(
            payload.label,
            start_fy=payload.start_fy,
            end_fy=payload.end_fy,
            years=payload.years,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/horizons/{horizon_id}")
def delete_horizon(horizon_id: str):
    try:
        return admin_settings.delete_horizon(horizon_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
