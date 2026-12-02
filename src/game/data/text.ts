export const FIRST = ['Wobble', 'Beans', 'Biscuit', 'Spud', 'Lucky', 'Noodle', 'Brick', 'Pickles', 'Tiny', 'Gravy', 'Boots', 'Pancake', 'Trouble', 'Crumpet', 'Bungle', 'Muffin', 'Socks', 'Turnip', 'Custard', 'Dodge', 'Waffles', 'Puddle', 'Sprout', 'Nugget', 'Kettle', 'Marmalade', 'Bucket', 'Doodle', 'Fudge', 'Toast'] as const;
export const LAST = ['Higgins', 'Plum', 'Barnaby', 'Fusspot', 'Gribble', 'McLow', 'Thistle', 'Ramsbottom', 'Pott', 'Snodgrass', 'Wiggles', 'Dunk', 'Crump', 'Bottomley', 'Fizzle', 'Ploughman', 'Tweed', 'Mudd', 'Oddly', 'Bramble', 'Sneed', 'Kipper', 'Lumley', 'Quibble', 'Stubbs', 'Trotter', 'Winkle', 'Yonder', 'Gumm', 'Hobbs'] as const;

export const EPITAPHS = [
  'Almost made it.', 'Should have stayed in the queue.', 'Excellent at paperwork.', 'Brave, loyal, terrible at dodging.',
  'Gone, but still on the payroll.', 'Promoted on Monday. Buried on Tuesday.', 'Asked for a transfer. Got one.',
  'Said it was only a small explosion.', 'Finally excused from morning drill.', 'Found the enemy. Eventually.',
  'Borrowed a spoon. Never returned it.', 'Thought cover was optional.', 'Technically followed orders.',
  'Left the kettle on.', 'Was told it would be character building.', 'Never late. Until now.',
  'Last words: "What does this do?"', 'Won the raffle. Wrong raffle.', 'Outstanding in this field.', 'Survived the canteen. Not the mission.',
] as const;

/** The company photographer, one line per take. */
export const PHOTO_LINES = [
  'Everybody say "insurance"!', 'Perfect. One more for safety.', 'Squeeze together, there is room now.', 'Who moved? Nobody? Exactly.', 'Lovely. Very natural light. Very... orange.',
  'You at the back, try to look alive.', 'Chin up. No, his. Never mind.', 'Next of kin get a free print!', 'Smaller group. Easier to frame.', 'And now a solo portrait. Cheer up!', 'Splendid turnout! Next company, please.', 'Fresh faces! Same smiles as before.',
] as const;
/** Small print on the title screen. */
export const SMALL_PRINT = ['Side effects may include death.', 'Uniform must be returned. Holes will be charged.', 'Free funeral with every enlistment.', 'No experience required. None will be gained.', 'Nine out of ten recruits did not reply to our survey.', 'Pension plan available. Historically unused.', 'Family discount on engraving.'] as const;

/** Signs held up by skeletons that have had enough. */
export const SIGNS = ['Happy now?', 'Already dead.', 'Seriously?', 'I have a union.', 'Ask my lawyer.', 'Off duty.', 'Was it the hat?', 'Closed for lunch.', 'One star.'] as const;

export const REMARKS = {
  promoted: ['I just got promoted!', "That's probably bad.", 'Does it come with a chair?'],
  move: ['Wrong way, boss!', 'On my way. Reluctantly.', 'Is it lunchtime yet?', 'Walking. My favourite.', 'After you. No, really.'],
  kill: ['Sorry!', 'That felt rude.', 'Put that in the report!', 'I meant to do that.'],
  hurt: ['I liked that helmet!', 'Ow! My good side!', "This wasn't in the brochure!"],
  death: ['Not the paperwork!', 'Tell them I was taller!', 'Well, that is annoying.', 'I had leave on Friday!'],
  boom: ['Was that us?', 'Bit loud.', 'Lovely. Do another.'],
  ammo: ['Out of bangs!', 'Click. Click. Oh.'],
  idle: ['So. Nice weather.', 'Did anyone bring snacks?', 'I can see my house. No I cannot.'],
} as const;
export type RemarkKind = keyof typeof REMARKS;

export function rating(success: boolean, lost: number, squad: number, seconds: number): string {
  if (!success) return lost >= squad ? 'Nobody Saw That Coming' : 'Questionable Leadership';
  if (lost === 0) return seconds < 90 ? 'Accidental Heroism' : 'Surprisingly Competent';
  return lost * 2 <= squad ? 'Mostly Alive' : 'Expensive Victory';
}
