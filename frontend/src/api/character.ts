import { apiClient } from './client';
import { CharacterSchema } from '../types';

export type Character = CharacterSchema;

export async function uploadCharacterPhoto(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetch('/api/v1/characters/upload', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    throw new Error('图片上传失败');
  }
  return response.json();
}

export async function updateCharacter(characterId: string, data: Partial<CharacterSchema>): Promise<CharacterSchema> {
  return apiClient.post<CharacterSchema>(`/api/v1/characters/update/${characterId}`, data);
}

export async function getLibraryCharacters(): Promise<CharacterSchema[]> {
  return apiClient.get<CharacterSchema[]>('/api/v1/characters/library');
}

export async function importFromLibrary(characterId: string, projectId: string): Promise<CharacterSchema> {
  return apiClient.post<CharacterSchema>(`/api/v1/characters/import/${characterId}/${projectId}`, {});
}

export async function saveToLibrary(characterId: string): Promise<CharacterSchema> {
  return apiClient.post<CharacterSchema>(`/api/v1/characters/library/save/${characterId}`, {});
}

export async function getProjectCharacters(projectId: string): Promise<CharacterSchema[]> {
  return apiClient.get<CharacterSchema[]>(`/api/v1/characters/project/${projectId}`);
}

export async function deleteCharacter(characterId: string): Promise<void> {
  return apiClient.delete(`/api/v1/characters/${characterId}`);
}

export async function deleteLibraryCharacter(characterId: string): Promise<void> {
  return apiClient.delete(`/api/v1/characters/${characterId}`);
}

export async function createCharacter(projectId: string, data: CharacterSchema): Promise<CharacterSchema> {
  return apiClient.post<CharacterSchema>(`/api/v1/characters/${projectId}`, data);
}

export async function createLibraryCharacter(data: CharacterSchema): Promise<CharacterSchema> {
  return apiClient.post<CharacterSchema>('/api/v1/characters/library', data);
}
