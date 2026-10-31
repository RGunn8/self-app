import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

const crons = cronJobs();

// Demo accounts are meant to be tried and left; anything a week old goes.
crons.daily('clean up old demo accounts', { hourUTC: 9, minuteUTC: 0 }, internal.users.cleanUpDemos, {});

export default crons;
