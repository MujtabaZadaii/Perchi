import { describe, expect, it } from 'vitest';
import { mergeAiDraft, parseAiJson, validateAiFields } from './ai-assist';
import { parseChat } from './order';

const HIS =
  'hello mera naam mujtaba hai aur mujhe kurta chaiye 2000 hazar ka cod pe chaiye hosue hai e65 karachi';

describe('AI merge/validation (mocked model JSON)', () => {
  it('fills a missing field from honest AI output', () => {
    const rules = parseChat('kurta chahiye do hazar ka cod, house E65 Karachi');
    expect(rules.name).toBe('');
    const merged = mergeAiDraft(
      rules,
      { name: null, amount: 2000, items: 'kurta' },
      'mera naam mujtaba hai, kurta chahiye do hazar ka cod, house E65 Karachi',
    );
    expect(merged.amount).toBe(2000);
    const merged2 = mergeAiDraft(
      rules,
      '{"name":"Mujtaba","amount":2000}',
      'mera naam mujtaba hai, kurta chahiye do hazar ka cod, house E65 Karachi',
    );
    expect(merged2.name).toBe('Mujtaba');
    expect(merged2.missing).not.toContain('name');
  });
  it('rejects a hallucinated phone that is not in the message', () => {
    const rules = parseChat(HIS);
    expect(rules.phone).toBe('');
    const merged = mergeAiDraft(
      rules,
      { phone: '03001234567', name: 'Mujtaba', amount: 2000 },
      HIS,
    );
    expect(merged.phone).toBe('');
    expect(merged.missing).toContain('phone');
  });
  it('rejects a hallucinated amount that cannot be derived from the message', () => {
    const source = 'mujhe kurta chahiye cod, naam Ali, Lahore, house 4';
    const rules = parseChat(source);
    expect(rules.amount).toBe(0);
    const merged = mergeAiDraft(rules, { amount: 9999 }, source);
    expect(merged.amount).toBe(0);
    expect(merged.missing).toContain('amount');
  });
  it('accepts an amount derived via hazar grammar (dhai hazar = 2500)', () => {
    const source = 'mujhe kurta chahiye dhai hazar ka, naam Ali, Lahore';
    const ai = validateAiFields(source, { amount: 2500, payment: 'COD' });
    expect(ai.amount).toBe(2500);
    expect(ai.payment).toBeUndefined(); // no explicit COD cue in the message
  });
  it('never overwrites a confident rule field', () => {
    const rules = parseChat(HIS);
    expect(rules.amount).toBe(2000);
    expect(rules.name).toBe('Mujtaba');
    const merged = mergeAiDraft(
      rules,
      { name: 'Karachi', amount: 2000, city: 'Karachi', items: 'kurta' },
      HIS,
    );
    expect(merged.name).toBe('Mujtaba');
    expect(merged.amount).toBe(2000);
    expect(merged.address).toBe('house E65');
  });
  it('rejects hallucinated name/city/item tokens individually', () => {
    const ai = validateAiFields(HIS, {
      name: 'Ahmed Raza',
      city: 'Lahore',
      items: 'blue shoes',
      address: 'house E65',
    });
    expect(ai.name).toBeUndefined();
    expect(ai.city).toBeUndefined();
    expect(ai.items).toBeUndefined();
    expect(ai.address).toBe('house E65'); // hosue canonicalizes to house
  });
  it('payment only from explicit cues', () => {
    expect(validateAiFields('kurta chahiye 2000 ka', { payment: 'COD' }).payment).toBeUndefined();
    expect(validateAiFields('kurta chahiye 2000 ka cod pe', { payment: 'COD' }).payment).toBe(
      'COD',
    );
    expect(
      validateAiFields('bayana 500 bhej diya', { payment: 'Advance', advance: 500 }).advance,
    ).toBe(500);
    expect(validateAiFields('kurta 2000 ka cod', { advance: 2000 }).advance).toBeUndefined(); // no advance cue
  });
  it('parses JSON wrapped in model chatter / think blocks', () => {
    expect(parseAiJson('<think>hmm</think> Here: {"name":"Ali","amount":2000} done')).toEqual({
      name: 'Ali',
      amount: 2000,
    });
    expect(parseAiJson('no json here')).toBeNull();
    expect(parseAiJson(null)).toBeNull();
  });
  it('AI failure shape leaves rules untouched', () => {
    const rules = parseChat(HIS);
    expect(mergeAiDraft(rules, 'garbage, no json', HIS)).toEqual(rules);
    expect(mergeAiDraft(rules, null, HIS)).toEqual(rules);
  });
});
