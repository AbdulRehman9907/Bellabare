// The topics shoppers pick on the support form. The list itself is edited under Admin > Pages.

/** Anyone can type any email address on the form and our reply goes to it, so strangers can't choose the subject line: only a listed topic is kept. */
export function pickTopic(typed: string, topics: string[]): string {
  return topics.includes(typed) ? typed : topics[topics.length - 1] ?? "Something else";
}
