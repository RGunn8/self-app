// All project writes. Local for now (store.ts); the calls are what an API-backed version keeps.
import { randomUUID } from 'expo-crypto';

import type { Project } from '@/features/projects/model';
import { getProjects, setProjects } from '@/features/projects/store';
import { getTasks, setTasks } from '@/features/tasks/store';

export interface ProjectInput {
  name: string;
  identityId: string | null;
  due: string | null;
}

const patch = (id: string, set: Partial<Project>) => setProjects((all) => all.map((p) => (p.id === id ? { ...p, ...set, updatedAt: Date.now() } : p)));

export const projectsRepo = {
  add(input: ProjectInput) {
    const now = Date.now();
    const project: Project = { id: randomUUID(), name: input.name.trim(), identityId: input.identityId, due: input.due, doneAt: null, createdAt: now, updatedAt: now };
    setProjects((all) => [...all, project]);
    return project.id;
  },
  update(id: string, input: ProjectInput) {
    patch(id, { name: input.name.trim(), identityId: input.identityId, due: input.due });
  },
  setDone(id: string, done: boolean) {
    patch(id, { doneAt: done ? Date.now() : null });
  },
  /** Delete a project. Its tasks stay, no longer part of anything. Returns what an undo needs. */
  remove(id: string): { project: Project; taskIds: string[] } | undefined {
    const project = getProjects().find((p) => p.id === id);
    if (!project) return undefined;
    const taskIds = getTasks().filter((t) => t.projectId === id).map((t) => t.id);
    setProjects((all) => all.filter((p) => p.id !== id));
    setTasks((all) => all.map((t) => (t.projectId === id ? { ...t, projectId: null } : t)));
    return { project, taskIds };
  },
  restore({ project, taskIds }: { project: Project; taskIds: string[] }) {
    setProjects((all) => (all.some((p) => p.id === project.id) ? all : [...all, project]));
    setTasks((all) => all.map((t) => (taskIds.includes(t.id) ? { ...t, projectId: project.id } : t)));
  },
};
