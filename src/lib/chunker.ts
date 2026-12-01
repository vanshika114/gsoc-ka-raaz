import type { RepositoryFile } from "@/lib/types";

export interface FileChunk {
  directory: string;
  files: RepositoryFile[];
}

const MAX_CHUNK_CHARACTERS = 110_000;

export function chunkFilesByDirectory(files: RepositoryFile[]): FileChunk[] {
  const directories = new Map<string, RepositoryFile[]>();
  for (const file of files) {
    const separator = file.path.lastIndexOf("/");
    const directory = separator === -1 ? "." : file.path.slice(0, separator);
    const group = directories.get(directory) ?? [];
    group.push(file);
    directories.set(directory, group);
  }

  const chunks: FileChunk[] = [];
  for (const [directory, directoryFiles] of directories) {
    let currentFiles: RepositoryFile[] = [];
    let currentCharacters = 0;
    for (const file of directoryFiles) {
      const fileCharacters = file.path.length + file.content.length;
      if (
        currentFiles.length > 0 &&
        currentCharacters + fileCharacters > MAX_CHUNK_CHARACTERS
      ) {
        chunks.push({ directory, files: currentFiles });
        currentFiles = [];
        currentCharacters = 0;
      }
      currentFiles.push(file);
      currentCharacters += fileCharacters;
    }
    if (currentFiles.length > 0) {
      chunks.push({ directory, files: currentFiles });
    }
  }
  return chunks;
}
