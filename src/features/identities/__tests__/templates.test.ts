/// <reference types="jest" />
import { MAX_IDENTITIES, MAX_SUGGESTIONS } from '@/features/identities/suggestions';
import { IDENTITY_NAMES, templateIdentities, templateTrackers } from '@/features/identities/templates';

describe('templateTrackers', () => {
  it('suggests trackers for an identity it recognises, the main one first', () => {
    const out = templateTrackers('Runner', '', []);
    expect(out[0].name).toBe('Runs');
    expect(out[0].weight).toBe(4);
    expect(out.map((t) => t.name)).toContain('Miles run');
  });

  it('reads the description as well as the name', () => {
    const names = templateTrackers('Better me', 'I want to read more books and meditate', []).map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['Pages read', 'Meditation']));
  });

  it('leaves out trackers the person already has, ignoring case', () => {
    const names = templateTrackers('Runner', '', ['runs']).map((t) => t.name);
    expect(names).not.toContain('Runs');
  });

  it('returns nothing rather than guessing', () => {
    expect(templateTrackers('Zorblax', 'qwerty', [])).toEqual([]);
  });

  it('caps the number of suggestions', () => {
    const out = templateTrackers('Healthy runner', 'gym, yoga, sleep, cooking, walking and reading', []);
    expect(out.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
  });

  it('keeps limits as limits', () => {
    const social = templateTrackers('Off my phone', 'less social media', []).find((t) => t.name === 'Social media');
    expect(social).toMatchObject({ direction: 'atMost', aggregation: 'total', unit: 'min' });
  });
});

describe('templateIdentities', () => {
  const text = 'I want to be a present dad, run a marathon next year, and finally get my finances in order.';

  it('finds the identities mentioned, in the order they were mentioned', () => {
    expect(templateIdentities(text).map((i) => i.name)).toEqual(['Present parent', 'Runner', 'Financially steady']);
  });

  it('makes the first core and the rest less central', () => {
    expect(templateIdentities(text).map((i) => i.priority)).toEqual(['core', 'important', 'supporting']);
  });

  it('gives each identity a distinct colour', () => {
    const accents = templateIdentities('writer, reader, runner and musician').map((i) => i.accent);
    expect(new Set(accents).size).toBe(accents.length);
  });

  it('shares a tracker suggested under two identities', () => {
    const [runner, calm] = templateIdentities('Run more and feel calm');
    const sleepA = runner.trackers.find((t) => t.name === 'Sleep');
    const sleepB = calm.trackers.find((t) => t.name === 'Sleep');
    expect(sleepA).toBeDefined();
    expect(sleepA).toBe(sleepB);
  });

  it('caps the number of identities', () => {
    expect(templateIdentities('run, write, save money, cook, meditate, play guitar').length).toBe(MAX_IDENTITIES);
  });

  it('does not read common phrases as goals', () => {
    expect(templateIdentities('I want to spend more time with my kids, I am kind of tired').map((i) => i.name)).toEqual(['Present parent']);
  });

  it('returns nothing when nothing matches', () => {
    expect(templateIdentities('qwerty asdf')).toEqual([]);
  });

  it('matches newer everyday identities and their trackers', () => {
    const ids = templateIdentities('I want to wake up early, learn Spanish, and keep my space organized.');
    expect(ids.map((i) => i.name)).toEqual(['Early riser', 'Learner', 'Language learner', 'Organized']);
    expect(templateTrackers('Cyclist', 'biking on weekends', []).map((t) => t.name)).toContain('Bike rides');
    expect(templateTrackers('Minimalist', 'declutter the house', []).map((t) => t.name)).toContain('Items decluttered');
  });
});

/** One natural sentence per identity. Each must match its own identity, so a new keyword that steals a match fails here. */
const SAMPLES: Record<string, string> = {
  Runner: 'I want to run a marathon',
  'Strong and fit': 'I want to get strong and lift heavier',
  Healthy: 'I want to be healthier and have more energy',
  Writer: 'I want to write a novel',
  Reader: 'I want to read more books',
  'Present parent': 'I want to be a present dad for my kids',
  'Loving partner': 'I want to be a better husband to my wife',
  'Good friend': 'I want to be a good friend and keep in touch',
  'Financially steady': 'I want to save money and get out of debt',
  Musician: 'I want to play guitar in a band',
  Calm: 'I want to feel calmer and less stressed',
  Learner: 'I want to keep learning new skills',
  Creative: 'I want to be more creative and make art',
  'Focused builder': 'I want to build my startup with deep work',
  'Home cook': 'I want to cook more meals at home',
  Outdoorsy: 'I want to spend more time outdoors',
  'Intentional with my phone': 'I want less social media and fewer distractions',
  Kind: 'I want to be kinder and volunteer',
  Faithful: 'I want to pray more and grow my faith',
  Cyclist: 'I want to ride my bike more',
  Swimmer: 'I want to swim laps every week',
  Yogi: 'I want to do more yoga',
  'Early riser': 'I want to be an early riser',
  'Well-rested': 'I want to get better sleep',
  'Mindful drinker': 'I want to drink less alcohol',
  Organized: 'I want to be more organized at home',
  Minimalist: 'I want to declutter my life',
  'Devoted pet owner': 'I want to be a better dog owner',
  Gardener: 'I want to grow a garden',
  'Language learner': 'I want to learn Spanish',
  Developer: 'I want to become a better developer',
  'Thoughtful leader': 'I want to be a better leader and mentor',
  'Confident speaker': 'I want to give better presentations',
  Grateful: 'I want to be more grateful',
  Journaler: 'I want to keep a journal',
  'Daily walker': 'I want to take daily walks',
  Photographer: 'I want to take better photographs',
  'Caring family member': 'I want to call my grandparents more',
  'Dedicated student': 'I want to do well as a student',
  'Chess player': 'I want to play chess every week',
  Traveler: 'I want to travel more and see new places',
  Podcaster: 'I want to start a podcast',
  Dancer: 'I want to dance more',
  Climber: 'I want to climb harder routes at the bouldering gym',
  Rower: 'I want to get into rowing',
  Skier: 'I want to ski more this winter',
  Surfer: 'I want to surf more often',
  'Tennis player': 'I want to play tennis again',
  Golfer: 'I want to play golf on weekends',
  'Handy at home': 'I want to get handy and finish home projects',
  Actor: 'I want to act in a local theatre production',
  Activist: 'I want to be an activist for justice',
  'Good neighbor': 'I want to be a good neighbor',
  Host: 'I want to host dinner parties',
  Baker: 'I want to bake sourdough bread',
  Birdwatcher: 'I want to get into birdwatching',
  Stargazer: 'I want to go stargazing',
  Teacher: 'I want to teach and tutor more',
  Crafter: 'I want to knit and sew more',
  'Martial artist': 'I want to train in jiu-jitsu',
  Stoic: 'I want to be more stoic',
  Sailor: 'I want to go sailing on weekends',
  Beekeeper: 'I want to look after my bees',
  Sustainable: 'I want to live more sustainably and go zero waste',
};

describe('every identity in the catalog', () => {
  it('has a sample sentence, so none goes untested', () => {
    expect(IDENTITY_NAMES.filter((n) => !(n in SAMPLES))).toEqual([]);
    expect(Object.keys(SAMPLES).filter((n) => !IDENTITY_NAMES.includes(n))).toEqual([]);
  });

  it.each(Object.entries(SAMPLES))('matches "%s" from its own sentence', (identity, sentence) => {
    expect(templateIdentities(sentence).map((i) => i.name)).toContain(identity);
  });
});
