import type { Manifest } from '@cs-kaoyan-radar/shared';
import type { AnomalyWarning } from './validate.js';

export interface BuildDiffReport {
  changedFiles: string[];
  addedFiles: string[];
  removedFiles: string[];
  anomalyWarnings: AnomalyWarning[];
  hasDataChanges: boolean;
}

export function computeBuildDiff(
  prevManifest: Manifest | null,
  nextFiles: Record<string, { sha256: string; size: number }>,
  anomalyWarnings: AnomalyWarning[]
): BuildDiffReport {
  const prevFiles = prevManifest?.files ?? {};
  const changedFiles: string[] = [];
  const addedFiles: string[] = [];
  const removedFiles: string[] = [];

  for (const [path, info] of Object.entries(nextFiles)) {
    if (!(path in prevFiles)) {
      addedFiles.push(path);
    } else if (prevFiles[path].sha256 !== info.sha256) {
      changedFiles.push(path);
    }
  }

  for (const path of Object.keys(prevFiles)) {
    if (!(path in nextFiles)) {
      removedFiles.push(path);
    }
  }

  const hasDataChanges =
    addedFiles.length > 0 || changedFiles.length > 0 || removedFiles.length > 0;

  return {
    changedFiles,
    addedFiles,
    removedFiles,
    anomalyWarnings,
    hasDataChanges,
  };
}
