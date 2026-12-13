import * as migration_20261127_094229_initial from './20261127_094229_initial';
import * as migration_20261127_150810_library from './20261127_150810_library';
import * as migration_20261127_155759_archives_team from './20261127_155759_archives_team';
import * as migration_20261130_022037_library_topics from './20261130_022037_library_topics';
import * as migration_20261130_140446_research_showcase from './20261130_140446_research_showcase';
import * as migration_20261210_102044_resource_views from './20261210_102044_resource_views';
import * as migration_20261213_140000_recent_reads from './20261213_140000_recent_reads';
import * as migration_20261213_140100_login_events from './20261213_140100_login_events';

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
    name: '20261130_022037_library_topics',
  },
  {
    up: migration_20261130_140446_research_showcase.up,
    down: migration_20261130_140446_research_showcase.down,
    name: '20261130_140446_research_showcase',
  },
  {
    up: migration_20261210_102044_resource_views.up,
    down: migration_20261210_102044_resource_views.down,
    name: '20261210_102044_resource_views'
  },
  {
    up: migration_20261213_140000_recent_reads.up,
    down: migration_20261213_140000_recent_reads.down,
    name: '20261213_140000_recent_reads',
  },
  {
    up: migration_20261213_140100_login_events.up,
    down: migration_20261213_140100_login_events.down,
    name: '20261213_140100_login_events',
  },
];
