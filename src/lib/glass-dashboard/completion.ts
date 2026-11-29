/** How complete a company profile is, and what is missing. Same fields as the classic dashboard. */
export function calculateCompanyCompletion(company: {
  company_name?: string | null; description?: string | null; logo_url?: string | null
  industry?: string | null; website?: string | null; location?: string | null
}) {
  const fields: [string, unknown][] = [
    ['Company name', company.company_name], ['Description', company.description], ['Logo', company.logo_url],
    ['Industry', company.industry], ['Website', company.website], ['Location', company.location],
  ]
  const missing = fields.filter(([, value]) => !value).map(([label]) => label)
  return { percentage: Math.round(((fields.length - missing.length) / fields.length) * 100), missing }
}
