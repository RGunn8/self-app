// Suggestions without AI: a curated catalog of trackers and identities, matched by keywords in what
// the person wrote. Runs on the phone with nothing sent anywhere, and answers in the same shapes as
// the AI (cleaned by the same rules), so screens can't tell which one they got.
import type { Period } from '@/features/metrics/model';
import {
  cleanIdentitySuggestions,
  cleanSuggestions,
  MAX_IDENTITIES,
  MAX_SUGGESTIONS,
  MAX_TRACKERS_EACH,
  type RawIdentitySuggestions,
  type RawSuggestions,
  type SuggestedIdentity,
  type SuggestedTracker,
} from '@/features/identities/suggestions';

type RawTracker = RawSuggestions['suggestions'][number];
type Template = Omit<RawTracker, 'importance'>;

const count = (name: string, unit: string, target: number, why: string, period: Period = 'week'): Template => ({
  name,
  why,
  aggregation: 'count',
  unit,
  target,
  period,
  direction: 'atLeast',
  defaultAmount: 1,
  step: 1,
});

const total = (name: string, unit: string, target: number, defaultAmount: number, step: number, why: string, period: Period = 'week'): Template => ({
  name,
  why,
  aggregation: 'total',
  unit,
  target,
  period,
  direction: 'atLeast',
  defaultAmount,
  step,
});

const TRACKERS = {
  runs: count('Runs', 'runs', 3, 'Every run, however short, is you being a runner.'),
  miles: total('Miles run', 'mi', 10, 3, 0.5, 'Watch your distance build week by week.'),
  workouts: count('Workouts', 'sessions', 3, 'Showing up to move is the habit that matters most.'),
  strength: count('Strength sessions', 'sessions', 2, 'A couple of sessions a week builds real strength.'),
  walks: count('Walks', 'walks', 4, 'Easy movement that fits into any day.'),
  stretching: total('Yoga or stretching', 'min', 60, 15, 5, 'A little time on your body keeps everything else going.'),
  sleep: { ...total('Sleep', 'h', 7.5, 7.5, 0.5, 'Rest is what everything else runs on.', 'day'), aggregation: 'average' },
  screenFree: count('Screen-free evenings', 'days', 4, 'Evenings off the phone give the time back to you.'),
  socialTime: {
    ...total('Social media', 'min', 30, 15, 5, 'Keeping it under a limit leaves room for what you care about.', 'day'),
    direction: 'atMost',
  },
  pages: total('Pages read', 'pages', 100, 20, 5, 'A few pages a day adds up to books.'),
  words: total('Words written', 'words', 2500, 500, 100, 'Writers write; the words are the proof.'),
  writingSessions: count('Writing sessions', 'sessions', 3, 'Sitting down to write is the part that counts.'),
  journal: count('Journal entries', 'entries', 4, 'A few lines is enough to notice how you’re doing.'),
  meditation: total('Meditation', 'min', 60, 10, 5, 'Small daily pauses add up to a calmer week.'),
  familyTime: total('Time with family', 'min', 300, 60, 15, 'Time together is what being there looks like.'),
  oneOnOne: count('One-on-one time', 'times', 3, 'Undivided attention, even for a few minutes, is what they remember.'),
  dateNights: count('Date nights', 'dates', 1, 'Making time for each other on purpose.'),
  friends: count('Time with friends', 'hangouts', 2, 'Friendships grow from showing up.'),
  calls: count('Calls to people you love', 'calls', 2, 'A quick call keeps people close.'),
  saved: total('Saved', '$', 100, 20, 5, 'Every bit you set aside is steadiness you’re building.'),
  noSpend: count('No-spend days', 'days', 3, 'Days without spending show you’re in control.'),
  budgetCheck: count('Budget check-ins', 'check-ins', 1, 'A quick look each week keeps money from surprising you.'),
  practice: total('Practice', 'min', 120, 20, 5, 'Regular practice is how you get better.'),
  study: total('Study time', 'min', 180, 30, 15, 'Steady study time is how new skills stick.'),
  homeCooked: count('Home-cooked meals', 'meals', 5, 'Cooking for yourself is care you can taste.'),
  water: total('Water', 'glasses', 8, 1, 1, 'Staying hydrated helps everything else.', 'day'),
  drinks: { ...total('Drinks', 'drinks', 4, 1, 1, 'Keeping it under a limit you choose.'), direction: 'atMost' },
  creative: count('Creative sessions', 'sessions', 3, 'Making things regularly is what makes you creative.'),
  deepWork: total('Deep work', 'min', 600, 60, 15, 'Focused hours are where the real work gets done.'),
  outside: total('Time outside', 'min', 150, 30, 15, 'Time outdoors resets your head.'),
  kindness: count('Acts of kindness', 'acts', 3, 'Small acts of kindness are who you are in action.'),
  faith: count('Prayer or reflection', 'days', 5, 'Quiet time with what matters most to you.'),
  rides: count('Bike rides', 'rides', 3, 'Getting on the bike is what makes you a cyclist.'),
  swims: count('Swims', 'swims', 2, 'Laps in the water build steady endurance.'),
  earlyMornings: count('Early mornings', 'days', 4, 'Starting the day on your own terms sets the tone.'),
  alcoholFree: count('Alcohol-free days', 'days', 5, 'Clear-headed days add up fast.'),
  tidyResets: count('Tidy resets', 'days', 5, 'Ten minutes of resetting keeps your space calm.'),
  weeklyPlan: count('Weekly planning', 'sessions', 1, 'A quiet plan each week keeps you ahead of the rush.'),
  declutter: count('Items decluttered', 'items', 10, 'Letting go of what you don’t need makes room for what matters.'),
  petTime: count('Walks or play with pet', 'days', 6, 'Showing up for them every day is the best part of their week.'),
  gardenTime: total('Garden time', 'min', 90, 20, 5, 'Tending a garden rewards steady, unhurried care.'),
  languagePractice: total('Language practice', 'min', 100, 15, 5, 'A little practice most days is how a new language sticks.'),
  coding: total('Coding', 'min', 300, 45, 15, 'Shipping code regularly is how you sharpen your craft.'),
  mentoring: count('Mentoring or 1:1s', 'sessions', 2, 'Investing in others is what real leadership looks like.'),
  speaking: count('Speaking practice', 'sessions', 2, 'Practicing out loud builds ease in front of any room.'),
  gratitude: count('Gratitude notes', 'days', 5, 'Noticing what’s good trains your eyes to see more of it.'),
  photoWalks: count('Photo sessions', 'sessions', 2, 'Carrying your camera is how you catch the moments worth keeping.'),
  puzzles: count('Puzzles solved', 'puzzles', 5, 'Every puzzle you finish sharpens how you think.'),
  newPlaces: count('New places visited', 'places', 1, 'Seeing somewhere new keeps life wide.', 'month'),
  episodes: count('Episodes recorded', 'episodes', 1, 'Each episode is you putting your ideas out there.'),
  danceSessions: count('Dance sessions', 'sessions', 2, 'Moving to music is its own kind of practice.'),
  climbing: count('Climbing sessions', 'sessions', 2, 'Time on the wall builds strength and patience.'),
  rowing: total('Rowing', 'min', 90, 20, 5, 'Steady strokes build real endurance.'),
  games: count('Games and rounds', 'games', 2, 'Playing regularly is how your game gets better.'),
  homeProjects: count('Home projects', 'projects', 1, 'Finishing one small fix at a time makes home feel like yours.', 'month'),
  rehearsals: count('Rehearsals', 'rehearsals', 2, 'Showing up to rehearse is how a performance comes together.'),
  actionsTaken: count('Actions taken', 'actions', 2, 'Small actions for what you believe in add up.'),
  neighborMoments: count('Neighborly moments', 'moments', 2, 'Simple hellos and favors build a place you belong.'),
  dinnersHosted: count('Dinners hosted', 'dinners', 1, 'Opening your table is how people feel welcome.', 'month'),
  bakes: count('Bakes', 'bakes', 1, 'Baking something for someone is care you can share.'),
  lessonsTaught: count('Lessons taught', 'lessons', 3, 'Teaching what you know helps someone else grow.'),
  craftSessions: count('Crafting sessions', 'sessions', 2, 'Working with your hands is calming and steady.'),
  beeChecks: count('Hive checks', 'checks', 1, 'A regular look at the hive keeps the colony healthy.'),
  zeroWaste: count('Zero-waste wins', 'wins', 3, 'Each thing you skip or reuse is a small win for the planet.'),
} satisfies Record<string, Template>;

type TrackerKey = keyof typeof TRACKERS;

/** Words that point at a tracker. A trailing * matches any word that starts with it ("meditat*"). */
const TRACKER_WORDS: Record<TrackerKey, string[]> = {
  runs: ['run*', 'jog*', 'marathon*', '5k', '10k'],
  miles: ['run*', 'jog*', 'marathon*', 'mile*'],
  workouts: ['fit', 'fitness', 'gym', 'workout*', 'exercis*', 'train*', 'athlet*', 'active'],
  strength: ['lift*', 'strong*', 'strength', 'weights', 'muscle*'],
  walks: ['walk*', 'hike', 'hikes', 'hiking', 'steps'],
  stretching: ['yoga', 'stretch*', 'flexib*', 'mobility'],
  sleep: ['sleep*', 'rested', 'tired', 'energy', 'energized'],
  screenFree: ['phone*', 'screen*', 'scroll*', 'doomscroll*', 'present'],
  socialTime: ['social media', 'instagram', 'tiktok', 'scroll*', 'doomscroll*'],
  pages: ['read', 'reader', 'reading', 'book*'],
  words: ['writ*', 'author', 'novel*', 'blog*'],
  writingSessions: ['writ*', 'author', 'novel*', 'poet*'],
  journal: ['journal*', 'reflect*', 'gratitude', 'grateful'],
  meditation: ['meditat*', 'mindful*', 'calm*', 'anxi*', 'stress*', 'peace*'],
  familyTime: ['family', 'parent*', 'dad', 'mom', 'mum', 'mother', 'father', 'kid*', 'child*', 'son', 'daughter*'],
  oneOnOne: ['parent*', 'dad', 'mom', 'mum', 'kid*', 'child*', 'son', 'daughter*'],
  dateNights: ['partner', 'wife', 'husband', 'marriage', 'married', 'spouse', 'relationship*', 'girlfriend', 'boyfriend'],
  friends: ['friend*', 'social', 'connect*', 'lonel*', 'community'],
  calls: ['calls', 'call my', 'keep in touch', 'in touch', 'grandparent*'],
  saved: ['save', 'saving*', 'money', 'financ*', 'debt*', 'invest*', 'wealth*', 'emergency fund'],
  noSpend: ['overspend*', 'spending less', 'spend less', 'frugal', 'impulse', 'budget*'],
  budgetCheck: ['budget*', 'financ*', 'money'],
  practice: ['music*', 'guitar*', 'piano', 'instrument*', 'sing', 'singing', 'singer', 'drum*', 'violin*', 'band', 'practi*'],
  study: ['learn*', 'study*', 'studies', 'course*', 'skill*', 'language*', 'spanish', 'french', 'coding', 'code', 'degree', 'student'],
  homeCooked: ['cook*', 'meal*', 'kitchen', 'chef'],
  water: ['water', 'hydrat*'],
  drinks: ['alcohol', 'drinking', 'sober*', 'beer*', 'wine'],
  creative: ['creat*', 'art', 'artist*', 'draw*', 'paint*', 'design*', 'photo*', 'craft*'],
  deepWork: ['deep work', 'focused work', 'career', 'business*', 'founder*', 'startup*', 'entrepreneur*', 'productiv*', 'side project*'],
  outside: ['outdoor*', 'outside', 'nature', 'hike', 'hiking', 'garden*', 'camp', 'camping'],
  kindness: ['kindness', 'kinder', 'volunteer*', 'generous', 'generosity'],
  faith: ['faith*', 'pray*', 'church', 'spiritual*', 'god', 'mosque', 'temple'],
  rides: ['cycl*', 'biking', 'bike*', 'bicycle*'],
  swims: ['swim*', 'laps', 'pool'],
  earlyMornings: ['early riser', 'wake up early', 'waking up early', 'morning person', 'early morning*'],
  alcoholFree: ['sober*', 'sobriety', 'alcohol-free', 'alcohol free', 'quit drinking', 'stop drinking', 'drink less'],
  tidyResets: ['organiz*', 'tidy*', 'clean*', 'neat', 'clutter*'],
  weeklyPlan: ['organiz*', 'planner', 'plan my week', 'weekly plan*'],
  declutter: ['minimalis*', 'declutter*', 'downsize*', 'less stuff'],
  petTime: ['dog', 'dogs', 'puppy', 'pet', 'pets', 'cat', 'cats'],
  gardenTime: ['garden*', 'plant*', 'houseplant*'],
  languagePractice: ['language*', 'spanish', 'french', 'german', 'japanese', 'italian', 'mandarin', 'bilingual', 'duolingo'],
  coding: ['coder', 'coding', 'developer', 'program*', 'software', 'engineer*'],
  mentoring: ['leader*', 'mentor*', 'coach*', 'manage*', 'teammate*'],
  speaking: ['public speak*', 'speaker', 'presentation*', 'communicat*', 'toastmasters'],
  gratitude: ['gratitude', 'grateful', 'thankful*'],
  photoWalks: ['photograph*', 'camera', 'photos'],
  puzzles: ['chess', 'puzzle*', 'sudoku', 'crossword*'],
  newPlaces: ['travel*', 'trip', 'trips', 'abroad', 'explor*', 'new places'],
  episodes: ['podcast*', 'episode*'],
  danceSessions: ['danc*'],
  climbing: ['climb*', 'bouldering'],
  rowing: ['rowing', 'rower*', 'erg'],
  games: ['tennis', 'golf*', 'pickleball', 'game*'],
  homeProjects: ['diy', 'handy*', 'renovat*', 'home project*'],
  rehearsals: ['acting', 'actor*', 'theat*', 'rehears*'],
  actionsTaken: ['activis*', 'advocat*', 'campaign*', 'justice', 'petition*'],
  neighborMoments: ['neighbo*'],
  dinnersHosted: ['host*', 'entertain*', 'dinner part*'],
  bakes: ['bak*', 'bread', 'sourdough', 'pastr*'],
  lessonsTaught: ['teach*', 'tutor*', 'classroom', 'lesson*'],
  craftSessions: ['knit*', 'sewing', 'crochet*', 'quilt*', 'embroider*', 'pottery', 'craft*'],
  beeChecks: ['beekeep*', 'bees', 'beehive*', 'hive*'],
  zeroWaste: ['zero waste', 'sustainab*', 'recycl*', 'compost*', 'eco friendly'],
};

interface IdentityTemplate {
  name: string;
  marker: string;
  accent: RawIdentitySuggestions['identities'][number]['accent'];
  description: string;
  words: string[];
  /** Most important first. */
  trackers: TrackerKey[];
}

const IDENTITIES: IdentityTemplate[] = [
  { name: 'Runner', marker: '🏃', accent: 'runner', description: 'You get out and run, week after week.', words: ['run*', 'jog*', 'marathon*', '5k', '10k'], trackers: ['runs', 'miles', 'sleep'] },
  {
    name: 'Strong and fit',
    marker: '💪',
    accent: 'teal',
    description: 'You move your body and keep getting stronger.',
    words: ['fit', 'fitness', 'gym', 'workout*', 'exercis*', 'lift*', 'strong*', 'strength', 'muscle*', 'athlet*', 'active'],
    trackers: ['workouts', 'strength', 'sleep'],
  },
  { name: 'Healthy', marker: '🌿', accent: 'teal', description: 'You look after your body so it can carry you.', words: ['health*', 'wellness', 'energy', 'energized', 'sleep*'], trackers: ['sleep', 'walks', 'homeCooked', 'water'] },
  { name: 'Writer', marker: '✍️', accent: 'writer', description: 'You write regularly and finish what you start.', words: ['writ*', 'author', 'novel*', 'blog*', 'poet*'], trackers: ['words', 'writingSessions', 'pages'] },
  { name: 'Reader', marker: '📚', accent: 'writer', description: 'You make time for books.', words: ['read', 'reader', 'reading', 'book*'], trackers: ['pages'] },
  {
    name: 'Present parent',
    marker: '👨‍👧',
    accent: 'parent',
    description: 'You’re there for your kids, attention and all.',
    words: ['parent*', 'dad', 'mom', 'mum', 'mother', 'father', 'kid*', 'child*', 'son', 'daughter*'],
    trackers: ['oneOnOne', 'familyTime', 'screenFree'],
  },
  {
    name: 'Loving partner',
    marker: '❤️',
    accent: 'parent',
    description: 'You make time for the person you share your life with.',
    words: ['partner', 'wife', 'husband', 'marriage', 'married', 'spouse', 'relationship*', 'girlfriend', 'boyfriend'],
    trackers: ['dateNights', 'screenFree'],
  },
  { name: 'Good friend', marker: '🤝', accent: 'teal', description: 'You show up for the people in your life.', words: ['friend*', 'connect*', 'lonel*', 'community', 'keep in touch'], trackers: ['friends', 'calls'] },
  {
    name: 'Financially steady',
    marker: '💰',
    accent: 'financial',
    description: 'You know where your money goes and keep some for later.',
    words: ['save', 'saving*', 'money', 'financ*', 'budget*', 'debt*', 'invest*', 'wealth*', 'frugal', 'overspend*'],
    trackers: ['saved', 'noSpend', 'budgetCheck'],
  },
  {
    name: 'Musician',
    marker: '🎸',
    accent: 'musician',
    description: 'You play regularly and keep improving.',
    words: ['music*', 'guitar*', 'piano', 'instrument*', 'sing', 'singing', 'singer', 'drum*', 'violin*', 'band'],
    trackers: ['practice'],
  },
  { name: 'Calm', marker: '🧘', accent: 'teal', description: 'You make room for quiet so stress doesn’t run your days.', words: ['calm*', 'meditat*', 'mindful*', 'anxi*', 'stress*', 'peace*'], trackers: ['meditation', 'journal', 'sleep'] },
  {
    name: 'Learner',
    marker: '🧠',
    accent: 'financial',
    description: 'You keep learning something new.',
    words: ['learn*', 'study*', 'studies', 'course*', 'skill*', 'language*', 'spanish', 'french', 'coding', 'degree', 'student'],
    trackers: ['study', 'pages'],
  },
  { name: 'Creative', marker: '🎨', accent: 'musician', description: 'You make things, regularly, for the joy of it.', words: ['creat*', 'art', 'artist*', 'draw*', 'paint*', 'design*', 'photo*', 'craft*'], trackers: ['creative'] },
  {
    name: 'Focused builder',
    marker: '🛠️',
    accent: 'runner',
    description: 'You put real hours into the work that matters to you.',
    words: ['deep work', 'focused work', 'career', 'business*', 'founder*', 'startup*', 'entrepreneur*', 'productiv*', 'side project*'],
    trackers: ['deepWork', 'socialTime'],
  },
  { name: 'Home cook', marker: '🍳', accent: 'financial', description: 'You feed yourself and the people you love.', words: ['cook*', 'meal*', 'kitchen', 'chef'], trackers: ['homeCooked'] },
  { name: 'Outdoorsy', marker: '🌲', accent: 'teal', description: 'You spend time outside and it shows.', words: ['outdoor*', 'outside', 'nature', 'hike', 'hiking', 'garden*', 'camp', 'camping'], trackers: ['outside', 'walks'] },
  {
    name: 'Intentional with my phone',
    marker: '📵',
    accent: 'writer',
    description: 'Your phone is a tool, not where your time disappears.',
    words: ['phone*', 'screen time', 'scroll*', 'doomscroll*', 'social media', 'instagram', 'tiktok', 'distract*'],
    trackers: ['socialTime', 'screenFree'],
  },
  { name: 'Kind', marker: '🌻', accent: 'parent', description: 'You look for ways to help.', words: ['kindness', 'kinder', 'volunteer*', 'generous', 'generosity'], trackers: ['kindness'] },
  { name: 'Faithful', marker: '🙏', accent: 'teal', description: 'You make time for your faith.', words: ['faith*', 'pray*', 'church', 'spiritual*', 'god', 'mosque', 'temple'], trackers: ['faith'] },
  { name: 'Cyclist', marker: '🚴', accent: 'runner', description: 'You get out on the bike and enjoy the ride.', words: ['cycl*', 'biking', 'bike*', 'bicycle*'], trackers: ['rides', 'sleep'] },
  { name: 'Swimmer', marker: '🏊', accent: 'teal', description: 'You make time for the water.', words: ['swim*', 'laps'], trackers: ['swims', 'sleep'] },
  { name: 'Yogi', marker: '🪷', accent: 'teal', description: 'You move with breath and keep your body supple.', words: ['yoga', 'yogi', 'stretch*', 'flexib*', 'mobility'], trackers: ['stretching', 'meditation'] },
  {
    name: 'Early riser',
    marker: '🌅',
    accent: 'runner',
    description: 'You start your mornings with quiet time before the rush.',
    words: ['early riser', 'wake up early', 'waking up early', 'morning person', 'early morning*'],
    trackers: ['earlyMornings', 'sleep'],
  },
  {
    name: 'Well-rested',
    marker: '😴',
    accent: 'writer',
    description: 'You protect your sleep so you can show up with energy.',
    words: ['well-rested', 'well rested', 'better sleep', 'sleep more', 'sleep better', 'insomnia'],
    trackers: ['sleep', 'screenFree'],
  },
  {
    name: 'Mindful drinker',
    marker: '🫖',
    accent: 'teal',
    description: 'You stay intentional about alcohol and enjoy clear-headed days.',
    words: ['sober*', 'sobriety', 'alcohol*', 'quit drinking', 'stop drinking', 'drink less'],
    trackers: ['alcoholFree', 'drinks'],
  },
  {
    name: 'Organized',
    marker: '🗂️',
    accent: 'financial',
    description: 'Your space and week feel clear instead of chaotic.',
    words: ['organiz*', 'tidy*', 'neat', 'clutter*'],
    trackers: ['tidyResets', 'weeklyPlan'],
  },
  {
    name: 'Minimalist',
    marker: '✨',
    accent: 'writer',
    description: 'You keep what you use and let go of the rest.',
    words: ['minimalis*', 'declutter*', 'downsize*', 'less stuff'],
    trackers: ['declutter', 'noSpend'],
  },
  {
    name: 'Devoted pet owner',
    marker: '🐕',
    accent: 'parent',
    description: 'You give your pet steady care and daily attention.',
    words: ['dog', 'dogs', 'puppy', 'pet', 'pets'],
    trackers: ['petTime', 'walks'],
  },
  {
    name: 'Gardener',
    marker: '🪴',
    accent: 'teal',
    description: 'You tend living things and enjoy watching them grow.',
    words: ['garden*', 'houseplant*'],
    trackers: ['gardenTime', 'outside'],
  },
  {
    name: 'Language learner',
    marker: '🗣️',
    accent: 'musician',
    description: 'You practice a little every day until the new language feels natural.',
    words: ['language*', 'spanish', 'french', 'german', 'japanese', 'italian', 'mandarin', 'bilingual', 'duolingo'],
    trackers: ['languagePractice', 'study'],
  },
  {
    name: 'Developer',
    marker: '💻',
    accent: 'runner',
    description: 'You build, ship, and keep sharpening your technical craft.',
    words: ['coder', 'coding', 'developer', 'program*', 'software', 'engineer*'],
    trackers: ['coding', 'deepWork'],
  },
  {
    name: 'Thoughtful leader',
    marker: '🧭',
    accent: 'financial',
    description: 'You support the people around you and lead with steadiness.',
    words: ['leader*', 'mentor*', 'coach*', 'manager'],
    trackers: ['mentoring', 'deepWork'],
  },
  {
    name: 'Confident speaker',
    marker: '🎤',
    accent: 'musician',
    description: 'You express ideas clearly in front of any room.',
    words: ['public speak*', 'speaker', 'presentation*', 'toastmasters'],
    trackers: ['speaking', 'writingSessions'],
  },
  {
    name: 'Grateful',
    marker: '💛',
    accent: 'parent',
    description: 'You pause to notice what’s already good in your life.',
    words: ['gratitude', 'grateful', 'thankful*'],
    trackers: ['gratitude', 'journal'],
  },
  {
    name: 'Journaler',
    marker: '📓',
    accent: 'writer',
    description: 'You put your thoughts on paper to understand yourself better.',
    words: ['journal*', 'diary'],
    trackers: ['journal'],
  },
  {
    name: 'Daily walker',
    marker: '🚶',
    accent: 'teal',
    description: 'You clear your head and move your body with regular walks.',
    words: ['walk*', 'steps'],
    trackers: ['walks', 'outside'],
  },
  {
    name: 'Photographer',
    marker: '📷',
    accent: 'musician',
    description: 'You notice the light and make time to shoot.',
    words: ['photograph*', 'camera'],
    trackers: ['photoWalks', 'creative'],
  },
  {
    name: 'Caring family member',
    marker: '🏡',
    accent: 'parent',
    description: 'You stay close to the people who raised you and grew up with you.',
    words: ['grandparent*', 'sibling*', 'brother', 'sister', 'extended family', 'caregiv*'],
    trackers: ['calls', 'familyTime'],
  },
  {
    name: 'Dedicated student',
    marker: '🎓',
    accent: 'financial',
    description: 'You stay on top of your studies without last-minute panic.',
    words: ['student', 'degree', 'exam*', 'college', 'university', 'grad school'],
    trackers: ['study', 'pages'],
  },
  { name: 'Chess player', marker: '♟️', accent: 'financial', description: 'You think several moves ahead and enjoy the long game.', words: ['chess'], trackers: ['puzzles', 'study'] },
  {
    name: 'Traveler',
    marker: '🧳',
    accent: 'teal',
    description: 'You go somewhere new whenever you can and come back with stories.',
    words: ['travel*', 'trip', 'abroad', 'wanderlust', 'backpack*'],
    trackers: ['newPlaces', 'walks'],
  },
  { name: 'Podcaster', marker: '🎙️', accent: 'writer', description: 'You turn your ideas into conversations other people can hear.', words: ['podcast*'], trackers: ['episodes', 'writingSessions'] },
  { name: 'Dancer', marker: '💃', accent: 'musician', description: 'You move to music and feel more like yourself on the floor.', words: ['danc*'], trackers: ['danceSessions', 'stretching'] },
  { name: 'Climber', marker: '🧗', accent: 'runner', description: 'You climb regularly and keep pushing for the next route.', words: ['climb*', 'bouldering'], trackers: ['climbing', 'strength'] },
  { name: 'Rower', marker: '🚣', accent: 'teal', description: 'You pull steady strokes and build endurance.', words: ['rowing', 'rower*'], trackers: ['rowing', 'workouts'] },
  { name: 'Skier', marker: '⛷️', accent: 'financial', description: 'You head for the snow whenever the season allows.', words: ['ski', 'skis', 'skiing', 'snowboard*'], trackers: ['outside', 'workouts'] },
  { name: 'Surfer', marker: '🏄', accent: 'teal', description: 'You read the waves and get in the water as often as you can.', words: ['surf*'], trackers: ['swims', 'outside'] },
  { name: 'Tennis player', marker: '🎾', accent: 'runner', description: 'You love a rally and keep your game sharp.', words: ['tennis', 'pickleball'], trackers: ['games', 'workouts'] },
  { name: 'Golfer', marker: '⛳', accent: 'teal', description: 'You walk the course, and enjoy every round.', words: ['golf*'], trackers: ['games', 'outside'] },
  { name: 'Handy at home', marker: '🔧', accent: 'financial', description: 'You fix and build things around the house yourself.', words: ['handy*', 'diy', 'renovat*', 'home project*', 'fix it'], trackers: ['homeProjects', 'tidyResets'] },
  { name: 'Actor', marker: '🎭', accent: 'musician', description: 'You step onto the stage and bring characters to life.', words: ['actor', 'actors', 'acting', 'theat*', 'drama'], trackers: ['rehearsals', 'practice'] },
  { name: 'Activist', marker: '✊', accent: 'parent', description: 'You act for what you believe in, not just think about it.', words: ['activis*', 'advocat*', 'campaign*', 'justice'], trackers: ['actionsTaken', 'kindness'] },
  { name: 'Good neighbor', marker: '🏘️', accent: 'teal', description: 'You know the people on your street and look out for them.', words: ['neighbo*'], trackers: ['neighborMoments', 'friends'] },
  { name: 'Host', marker: '🍽️', accent: 'financial', description: 'You open your home so people feel welcome at your table.', words: ['host', 'hosting', 'entertain*', 'dinner part*'], trackers: ['dinnersHosted', 'friends'] },
  { name: 'Baker', marker: '🥖', accent: 'writer', description: 'You bake for the people you care about, and for yourself.', words: ['bake*', 'baking', 'bread', 'sourdough', 'pastr*'], trackers: ['bakes', 'homeCooked'] },
  { name: 'Birdwatcher', marker: '🐦', accent: 'teal', description: 'You notice the small things in nature and keep a list.', words: ['bird*', 'birding', 'binocular*'], trackers: ['outside', 'walks'] },
  { name: 'Stargazer', marker: '🔭', accent: 'writer', description: 'You look up at the night sky and let it put things in perspective.', words: ['stargaz*', 'astronomy', 'telescope'], trackers: ['outside', 'sleep'] },
  { name: 'Teacher', marker: '🍎', accent: 'financial', description: 'You help others understand things, one lesson at a time.', words: ['teach*', 'tutor*', 'classroom'], trackers: ['lessonsTaught', 'study'] },
  { name: 'Crafter', marker: '🧶', accent: 'musician', description: 'You make things by hand and find real calm in it.', words: ['knit*', 'sewing', 'sew', 'crochet*', 'quilt*', 'embroider*', 'pottery'], trackers: ['craftSessions', 'creative'] },
  { name: 'Martial artist', marker: '🥋', accent: 'runner', description: 'You train with discipline, and carry it into the rest of your life.', words: ['martial art*', 'karate', 'judo', 'jiu jitsu', 'bjj', 'boxing', 'kickbox*', 'taekwondo'], trackers: ['workouts', 'strength'] },
  { name: 'Stoic', marker: '🏛️', accent: 'teal', description: 'You focus on what you can control and reflect on it daily.', words: ['stoic*', 'philosoph*'], trackers: ['journal', 'meditation'] },
  { name: 'Sailor', marker: '⛵', accent: 'teal', description: 'You love being out on the water, with the wind doing the work.', words: ['sail', 'sailing', 'sailor*', 'boat*', 'regatta*'], trackers: ['outside', 'swims'] },
  { name: 'Beekeeper', marker: '🐝', accent: 'financial', description: 'You care for a hive and watch a whole colony thrive.', words: ['beekeep*', 'bees', 'beehive*'], trackers: ['beeChecks', 'outside'] },
  { name: 'Sustainable', marker: '♻️', accent: 'teal', description: 'You make choices that leave less behind.', words: ['sustainab*', 'zero waste', 'zero-waste', 'recycl*', 'compost*', 'eco friendly', 'eco-friendly'], trackers: ['zeroWaste', 'walks'] },
];

/** Every identity name in the catalog, so tests can check each one is reachable. */
export const IDENTITY_NAMES = IDENTITIES.map((i) => i.name);

const normalize = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where the first of `words` appears in normalized text, or -1. Whole words, plurals included, unless the word ends with *. */
function firstHit(text: string, words: string[]): number {
  let first = -1;
  for (const w of words) {
    const stem = w.endsWith('*');
    const body = escape(normalize(stem ? w.slice(0, -1) : w).trim());
    const at = text.search(new RegExp(stem ? ` ${body}` : ` ${body}(s|es)? `));
    if (at >= 0 && (first < 0 || at < first)) first = at;
  }
  return first;
}

const hits = (text: string, words: string[]) => firstHit(text, words) >= 0;
const withImportance = (keys: TrackerKey[]): RawTracker[] => keys.map((k, i) => ({ ...TRACKERS[k], importance: i === 0 ? 'high' : 'normal' }));

/**
 * Trackers for an identity from its name and description: those of identities it sounds like,
 * then any the words point at directly. Empty when nothing matches; nothing is made up.
 */
export function templateTrackers(name: string, description: string, existingNames: string[]): SuggestedTracker[] {
  const n = normalize(name);
  const d = normalize(description);
  const score = new Map<TrackerKey, number>();
  const add = (k: TrackerKey, s: number) => score.set(k, (score.get(k) ?? 0) + s);
  for (const id of IDENTITIES) {
    const weight = hits(n, id.words) ? 3 : hits(d, id.words) ? 1 : 0;
    // Earlier trackers in a template matter more to it.
    if (weight) id.trackers.forEach((k, i) => add(k, weight + (id.trackers.length - i) * 0.1));
  }
  for (const [k, words] of Object.entries(TRACKER_WORDS) as [TrackerKey, string[]][]) {
    if (hits(n, words)) add(k, 2);
    if (hits(d, words)) add(k, 1);
  }
  const ranked = [...score].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return cleanSuggestions({ suggestions: withImportance(ranked) }, existingNames).slice(0, MAX_SUGGESTIONS);
}

/**
 * Identities from what someone wrote at onboarding, in the order they mentioned them: the first is
 * core, the next important, the rest supporting. A tracker shared by two (Sleep) is the same tracker.
 */
export function templateIdentities(text: string): SuggestedIdentity[] {
  const t = normalize(text);
  const found = IDENTITIES.map((id) => ({ id, at: firstHit(t, id.words) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_IDENTITIES);
  const raw: RawIdentitySuggestions = {
    identities: found.map(({ id }, i) => ({
      name: id.name,
      marker: id.marker,
      accent: id.accent,
      priority: i === 0 ? 'core' : i === 1 ? 'important' : 'supporting',
      description: id.description,
      trackers: withImportance(id.trackers.slice(0, MAX_TRACKERS_EACH)),
    })),
  };
  return cleanIdentitySuggestions(raw);
}
