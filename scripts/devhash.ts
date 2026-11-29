// Print a phrase's hash for src/ui/commands.ts, so the phrase itself never goes in the public repo:
//   npm run -s devhash            (asks for the phrase, which then stays out of your shell history)
//   npm run -s devhash -- "a phrase"
import { createInterface } from 'node:readline/promises';
import { normalizePhrase, phraseHash } from '../src/ui/phrase';

let phrase = process.argv.slice(2).join(' ');
if (!phrase) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  phrase = await rl.question('Phrase: ');
  rl.close();
}
if (!normalizePhrase(phrase)) {
  console.error('No phrase given.');
  process.exit(1);
}
console.log(await phraseHash(phrase));
