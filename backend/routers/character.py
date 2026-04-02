from __future__ import annotations

import os
import uuid
import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import get_db
from db import crud
from models.schema import CharacterSchema

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/characters", tags=["characters"])

UPLOAD_DIR = "/Users/a1234/Marsh/myProject/hailuo/backend/uploads"

@router.post("/upload", summary="Upload a character photo")
async def upload_character_photo(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    
    file_extension = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    
    with open(file_path, "wb") as buffer:
        buffer.write(await file.read())
    
    # In a real app, this would be a full URL. 
    # For local dev, we return the relative path that will be served as static.
    return {"url": f"/uploads/{unique_filename}"}


@router.post("/update/{character_id}", response_model=CharacterSchema)
async def update_character(
    character_id: str,
    char_data: dict,
    db: AsyncSession = Depends(get_db)
):
    db_char = await crud.get_character(db, character_id)
    if not db_char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    for key, value in char_data.items():
        if hasattr(db_char, key):
            setattr(db_char, key, value)
    
    await db.commit()
    await db.refresh(db_char)
    return db_char


@router.get("/project/{project_id}", response_model=List[CharacterSchema])
async def get_project_characters(
    project_id: str,
    db: AsyncSession = Depends(get_db)
):
    chars = await crud.get_characters_by_project(db, project_id)
    return [CharacterSchema.model_validate(c) for c in chars]


@router.post("/library", response_model=CharacterSchema, status_code=status.HTTP_201_CREATED)
async def create_library_character(
    char_data: CharacterSchema,
    db: AsyncSession = Depends(get_db)
):
    return await crud.create_character(db, None, char_data)


@router.get("/library", response_model=List[CharacterSchema])
async def get_library_characters(
    db: AsyncSession = Depends(get_db)
):
    chars = await crud.get_library_characters(db)
    return [CharacterSchema.model_validate(c) for c in chars]


@router.post("/library/save/{character_id}", response_model=CharacterSchema)
async def save_to_library(
    character_id: str,
    db: AsyncSession = Depends(get_db)
):
    source_char = await crud.get_character(db, character_id)
    if not source_char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    # Save to library = create a copy with project_id=None
    lib_char = await crud.create_character(db, None, CharacterSchema.model_validate(source_char))
    return lib_char


@router.post("/import/{character_id}/{project_id}", response_model=CharacterSchema)
async def import_from_library(
    character_id: str,
    project_id: str,
    db: AsyncSession = Depends(get_db)
):
    new_char = await crud.clone_character_to_project(db, character_id, project_id)
    if not new_char:
        raise HTTPException(status_code=404, detail="Character not found")
    return new_char


@router.post("/{project_id}", response_model=CharacterSchema, status_code=status.HTTP_201_CREATED)
async def create_character(
    project_id: str,
    char_data: CharacterSchema,
    db: AsyncSession = Depends(get_db)
):
    return await crud.create_character(db, project_id, char_data)


@router.delete("/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_character(
    character_id: str,
    db: AsyncSession = Depends(get_db)
):
    success = await crud.delete_character(db, character_id)
    if not success:
        raise HTTPException(status_code=404, detail="Character not found")
    return None
