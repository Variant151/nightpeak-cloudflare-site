// The blog's topics. Add, rename or remove one here and both the writing page and the blog follow.
// Stories keep topics by name, so renaming one leaves older stories with the old name as a plain tag.
const SECTIONS = {
  Personal: ['Life lately', 'Growing up', 'Family', 'Friendship', 'Identity', 'Faith', 'Home', 'Travel', 'Work and ambition', 'Money', 'Body and health', 'Creativity', 'Milestones', 'Lessons learned', 'Regrets', 'Letters to myself'],
  'Mental health': ['Anxiety', 'Depression', 'Stress', 'Burnout', 'Overthinking', 'Loneliness', 'Grief', 'Trauma', 'Anger', 'Self-worth', 'Boundaries', 'Therapy', 'Medication', 'ADHD and focus', 'Sleep', 'Asking for help', 'Healing', 'Good days'],
  Romance: ['Falling in love', 'Crushes', 'First dates', 'Dating apps', 'Situationships', 'Being single', 'Long distance', 'Relationships', 'Marriage', 'Intimacy', 'Trust', 'Red flags', 'Heartbreak', 'Moving on', 'Second chances', 'Unrequited love', 'Love letters', 'Date ideas'],
};

const topic = (name, section) => ({ name, section, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') });
export const sections = Object.entries(SECTIONS).map(([name, list]) => ({ ...topic(name, name), topics: list.map((t) => topic(t, name)) }));
const every = sections.flatMap((s) => [s, ...s.topics]);
const byName = new Map(every.map((t) => [t.name.toLowerCase(), t]));

export const findTopic = (name) => byName.get(String(name || '').toLowerCase());
export const topicAt = (slug) => every.find((t) => t.slug === slug);
// A story is in a section when it has the section itself or any topic inside it.
export const isIn = (tags, t) => tags.some((name) => { const has = findTopic(name); return has && (has === t || (t.topics && has.section === t.name)); });
