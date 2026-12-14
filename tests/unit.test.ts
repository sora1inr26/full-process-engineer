import { describe, expect, it } from 'vitest';
import { can } from '../src/server/domain/permissions';
import { parseJsonObject, parseOpsTasks, codegenSchema, retroSchema } from '../src/server/workflow/json';
import { buildSkillContext, skillCatalog, skillVersion } from '../src/server/ai/skills';
import type { Project } from '../src/shared/types';

describe('permissions', () => {
  it('gives the super admin every command', () => {
    expect(can('admin', 'requirements:review')).toBe(true);
    expect(can('admin', 'development:submit')).toBe(true);
    expect(can('admin', 'deployment:verify')).toBe(true);
    expect(can('admin', 'project:models')).toBe(true);
    expect(can('admin', 'project:delete')).toBe(true);
    expect(can('admin', 'workspace:edit')).toBe(true);
  });

  it('keeps functional roles scoped', () => {
    expect(can('dev', 'requirements:review')).toBe(false);
    expect(can('tester', 'development:plan-review')).toBe(false);
    expect(can('deployer', 'testing:run')).toBe(false);
    expect(can('runner', 'operations:review')).toBe(true);
    expect(can('tester', 'testing:manual-fail')).toBe(true);
    expect(can('dev', 'testing:manual-fail')).toBe(false);
    expect(can('pm', 'project:delete')).toBe(false);
    expect(can('dev', 'project:delete')).toBe(false);
    expect(can('pm', 'requirements:review')).toBe(true);
  });
});

describe('curated skill matrix', () => {
  it('loads multiple licensed sources and pins a version', () => {
    const catalog = skillCatalog();
    expect(catalog.length).toBeGreaterThanOrEqual(26);
    expect(new Set(catalog.map((skill) => skill.sourceId)).size).toBe(7);
    expect(catalog.some((skill) => skill.id === 'microsoft/azure-deploy')).toBe(true);
    expect(catalog.some((skill) => skill.id === 'playwright/playwright-skill')).toBe(true);
    expect(catalog.some((skill) => skill.id === 'apple-design/apple-design')).toBe(true);
    expect(skillVersion()).toBe('2026-12-14.1');
  });

  it('activates platform skills only for matching projects', () => {
    const project = {
      name: 'Azure portal',
      client: '',
      description: 'Deploy an Azure App Service',
      techStack: 'Node.js, Azure App Service',
      deployCommand: 'azd up',
    } as Project;
    const withAzure = buildSkillContext('deployer', project);
    expect(withAzure).toContain('microsoft/azure-deploy');
    expect(withAzure).toContain('microsoft/azure-validate');

    const withoutAzure = buildSkillContext('deployer', {
      ...project,
      name: 'Local portal',
      techStack: 'Node.js',
      description: 'A local CLI',
      deployCommand: '',
    });
    expect(withoutAzure).not.toContain('microsoft/azure-deploy');
  });

  it('injects the Apple design brief only for interface projects', () => {
    const webProject = {
      name: 'Brand site',
      client: '',
      description: 'Marketing site revamp',
      techStack: 'React, Electron, Vite',
    } as Project;
    const withDesign = buildSkillContext('coder', webProject);
    expect(withDesign).toContain('apple-design/apple-design');
    expect(withDesign).toContain('4.5:1');
    expect(withDesign).toContain('Improvement mode');

    const backend = buildSkillContext('coder', {
      ...webProject,
      name: 'Batch importer',
      description: 'Nightly CSV ingest into SQLite',
      techStack: 'Node.js, SQLite',
    });
    expect(backend).not.toContain('apple-design/apple-design');
    expect(buildSkillContext('deployer', webProject)).not.toContain('apple-design/apple-design');
  });
});

describe('structured output parsing', () => {
  it('parses JSON wrapped in a fenced block', () => {
    const value = parseJsonObject('~~~json\n{"summary":"ok","files":[]}\n~~~');
    expect(value).toEqual({ summary: 'ok', files: [] });
  });

  it('validates generated file structure', () => {
    const parsed = codegenSchema.parse({
      summary: 'ok',
      files: [{ path: 'src/app.ts', content: 'export const x = 1;' }],
    });
    expect(parsed.files[0]?.path).toBe('src/app.ts');
  });

  it('extracts ops checklist items', () => {
    const tasks = parseOpsTasks('- [ ] health check\n- [x] inspect logs\n- [ ] backup');
    expect(tasks).toHaveLength(3);
    expect(tasks[1]?.done).toBe(true);
  });

  it('validates retro payload', () => {
    const result = retroSchema.parse({
      title: 'Retro',
      summary: 'Useful',
      content: '# Retro',
      tags: ['typescript'],
    });
    expect(result.tags).toEqual(['typescript']);
  });
});
