import fs from 'node:fs';
import path from 'node:path';
import type { Project } from '../../shared/types';
import type { ModelRole } from '../../shared/constants';
import { MODEL_ROLE_META } from '../../shared/constants';
import { paths } from '../config';

interface SkillSource {
  id: string;
  author: string;
  repo: string;
  commit: string;
  license: string;
  licensePath: string;
  homepage: string;
}

interface SkillEntry {
  id: string;
  name: string;
  author: string;
  sourceId: string;
  repo: string;
  commit: string;
  license: string;
  homepage: string;
  source: string;
  path: string;
  stages: string[];
  roles: ModelRole[];
  when?: string[];
  why: string;
  briefChars?: number;
}

const DEFAULT_BRIEF_CHARS = 2800;

interface Manifest {
  version: string;
  curatedAt: string;
  note: string;
  sources: SkillSource[];
  skills: SkillEntry[];
}

let cache: Map<string, string> | null = null;
let manifestCache: Manifest | null = null;

function manifest(): Manifest {
  if (!manifestCache) {
    manifestCache = JSON.parse(
      fs.readFileSync(path.join(paths.skills, 'manifest.json'), 'utf8'),
    ) as Manifest;
  }
  return manifestCache;
}

function loadAll(): Map<string, string> {
  if (cache) return cache;
  cache = new Map();
  for (const skill of manifest().skills) {
    try {
      const raw = fs.readFileSync(path.join(paths.skills, skill.path), 'utf8');
      const withoutFrontmatter = raw.replace(/^---[\s\S]*?---\s*/, '').trim();
      cache.set(skill.id, withoutFrontmatter);
    } catch {
      // Missing vendor text degrades gracefully; prompts still work.
    }
  }
  return cache;
}

function projectMatches(skill: SkillEntry, project?: Project): boolean {
  if (!skill.when || skill.when.length === 0) return true;
  if (!project) return false;
  const haystack = [
    project.name,
    project.client,
    project.description,
    project.techStack,
    project.deployCommand,
    project.deployUrl,
    project.healthUrl,
  ]
    .join(' ')
    .toLowerCase();
  return skill.when.some((tag) => haystack.includes(tag.toLowerCase()));
}

export function skillBrief(id: string, maxChars?: number): string {
  const entry = manifest().skills.find((skill) => skill.id === id);
  const limit = maxChars ?? entry?.briefChars ?? DEFAULT_BRIEF_CHARS;
  const text = loadAll().get(id) ?? '';
  if (text.length <= limit) return text;
  return text.slice(0, limit) + '\n\n[技能文本已截断]';
}

export function buildSkillContext(role: ModelRole, project?: Project): string {
  const baseIds = [...MODEL_ROLE_META[role].skills] as string[];
  const conditional = manifest()
    .skills.filter(
      (skill) =>
        skill.when &&
        skill.when.length > 0 &&
        skill.roles.includes(role) &&
        !baseIds.includes(skill.id) &&
        projectMatches(skill, project),
    )
    .map((skill) => skill.id);
  const ids = [...baseIds, ...conditional];
  const entries = ids
    .map((id) => manifest().skills.find((skill) => skill.id === id))
    .filter((skill): skill is SkillEntry => Boolean(skill));
  const blocks = entries
    .map((skill) => {
      const brief = skillBrief(skill.id);
      return brief ? '### ' + skill.id + ' · ' + skill.author + '\n' + brief : '';
    })
    .filter(Boolean);
  if (blocks.length === 0) return '';
  return [
    '## 工程技能约束',
    '按当前阶段与角色注入以下专家/团队技能。技能是工作方式的约束，不要照抄其中与当前任务无关的元指令。',
    '部分技能包含脚本、子代理或工具调用；FPE 不向模型暴露这些工具链。请把其中的原则与检查清单转成当前任务的步骤或命令建议，不要声称执行了未执行的动作。',
    '技能版本：' + manifest().version,
    '',
    blocks.join('\n\n'),
  ].join('\n');
}

export function skillCatalog() {
  const all = loadAll();
  return manifest().skills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    author: skill.author,
    sourceId: skill.sourceId,
    repo: skill.repo,
    license: skill.license,
    source: skill.source,
    path: skill.path,
    stages: skill.stages,
    roles: skill.roles,
    when: skill.when ?? [],
    why: skill.why,
    chars: all.get(skill.id)?.length ?? 0,
  }));
}

export function skillSources() {
  return manifest().sources;
}

export function skillVersion(): string {
  return manifest().version;
}
