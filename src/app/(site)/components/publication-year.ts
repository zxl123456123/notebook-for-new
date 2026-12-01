export function publicationYear(value?: string | number | null) {
  const match = /^(\d{4})年?$/.exec(String(value ?? '').trim())
  return match ? Number(match[1]) : -1
}
