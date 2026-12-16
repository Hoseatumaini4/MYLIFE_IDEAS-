// Downloads every entry that is new or newer on the server, including ones written offline and uploaded late.
// Compares ids and times first, so unchanged entries are not downloaded again.
export async function pull(sb, db) {
  const want = [];
  for (let from = 0; ; ) {
    const { data, error } = await sb.from('entries').select('id,updated_at').order('id').range(from, from + 999);
    if (error) throw error;
    if (!data.length) break;
    for (const r of data) {
      const l = await db.entries.get(r.id);
      if (!l || (!l.dirty && Date.parse(l.updated_at) < Date.parse(r.updated_at))) want.push(r.id);
    }
    from += data.length;
  }
  for (let i = 0; i < want.length; i += 100) {
    const { data, error } = await sb.from('entries').select('*').in('id', want.slice(i, i + 100));
    if (error) throw error;
    for (const r of data) {
      const l = await db.entries.get(r.id);
      if (!l || !l.dirty) await db.entries.put({ ...r, dirty: 0, pending: 0 });
    }
  }
}
