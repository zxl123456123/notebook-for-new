import * as migration_20261127_094229_initial from './20261127_094229_initial';
import * as migration_20261127_150810_library from './20261127_150810_library';
import * as migration_20261127_155759_archives_team from './20261127_155759_archives_team';
import * as migration_20261130_022037_library_topics from './20261130_022037_library_topics';

export const migrations = [
  {
    up: migration_20261127_094229_initial.up,
    down: migration_20261127_094229_initial.down,
    name: '20261127_094229_initial',
  },
  {
    up: migration_20261127_150810_library.up,
    down: migration_20261127_150810_library.down,
    name: '20261127_150810_library',
  },
  {
    up: migration_20261127_155759_archives_team.up,
    down: migration_20261127_155759_archives_team.down,
    name: '20261127_155759_archives_team',
  },
  {
    up: migration_20261130_022037_library_topics.up,
    down: migration_20261130_022037_library_topics.down,
    name: '20261130_022037_library_topics'
  },
];
