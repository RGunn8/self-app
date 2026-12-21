// Projects, kept on this device only while the backend is being replaced. Everything else reads
// through useProjects and writes through repo.ts, so swapping this for an API touches only here.
import type { Project } from '@/features/projects/model';
import { localTable } from '@/shared/db/local';

const table = localTable<Project>('projects:v1', (a, b) => a.createdAt - b.createdAt);

export const useProjects = () => table.useRows((s) => s.rows);
export const getProjects = table.getRows;
export const setProjects = table.setRows;
