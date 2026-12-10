import crypto from 'node:crypto';
import type { Review, ReviewDecision, Role, Stage } from '../../../shared/types';
import { all, now, run } from '../client';

interface ReviewRow {
  id: string;
  project_id: string;
  stage: Stage;
  target_type: string;
  target_id: string;
  role: Role;
  decision: ReviewDecision;
  feedback: string;
  created_at: string;
}

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    projectId: row.project_id,
    stage: row.stage,
    targetType: row.target_type,
    targetId: row.target_id,
    role: row.role,
    decision: row.decision,
    feedback: row.feedback,
    createdAt: row.created_at,
  };
}

export interface NewReview {
  projectId: string;
  stage: Stage;
  targetType: string;
  targetId: string;
  role: Role;
  decision: ReviewDecision;
  feedback: string;
}

export function insertReview(input: NewReview): Review {
  const id = crypto.randomUUID();
  run(
    `INSERT INTO reviews (id, project_id, stage, target_type, target_id, role, decision, feedback, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.projectId,
    input.stage,
    input.targetType,
    input.targetId,
    input.role,
    input.decision,
    input.feedback,
    now(),
  );
  return getReview(id)!;
}

export function getReview(id: string): Review | undefined {
  const row = all<ReviewRow>('SELECT * FROM reviews WHERE id = ?', id)[0];
  return row ? mapReview(row) : undefined;
}

export function listReviews(projectId: string, limit = 60): Review[] {
  return all<ReviewRow>(
    'SELECT * FROM reviews WHERE project_id = ? ORDER BY created_at DESC LIMIT ?',
    projectId,
    limit,
  ).map(mapReview);
}
