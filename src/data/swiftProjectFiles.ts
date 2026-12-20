import workflowYaml from '../../.github/workflows/build-ipa.yml?raw';
import { SWIFT_CORE_FILES, type SwiftProjectFile } from './swiftCoreFiles';
import { SWIFT_VIEW_FILES } from './swiftViewFiles';

export type { SwiftProjectFile };

export const GITHUB_WORKFLOW_FILE: SwiftProjectFile = {
  path: '.github/workflows/build-ipa.yml',
  folder: 'GitHub Actions',
  name: 'build-ipa.yml',
  language: 'yaml',
  summary: 'Автосборка Appleseum .ipa на macos-latest: unsigned по умолчанию или signed с GitHub Secrets.',
  content: workflowYaml,
};

export const ALL_SWIFT_PROJECT_FILES: SwiftProjectFile[] = [
  GITHUB_WORKFLOW_FILE,
  ...SWIFT_CORE_FILES,
  ...SWIFT_VIEW_FILES,
];

export const PROJECT_FOLDER_ORDER = [
  'GitHub Actions',
  'Корень проекта',
  'Appleseum',
  'Appleseum/Models',
  'Appleseum/Core',
  'Appleseum/Views',
  'Appleseum/Resources',
];
