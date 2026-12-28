export async function loadCatPages(makeQuery) {
  const all = []
  const pageSize = 500
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await makeQuery().range(start, start + pageSize - 1)
    if (error) throw error
    all.push(...(data || []))
    if (!data || data.length < pageSize) return all
  }
}
