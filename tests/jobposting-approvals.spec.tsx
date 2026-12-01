import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import JobDetailPage, { generateMetadata } from '@/app/jobs/[id]/page';
import JobCard from '@/components/JobCard';
import JobDetailPane from '@/components/JobDetailPane';
import type { SalaryType } from '@/lib/types';
import observedJobs from './fixtures/approved-job-listings.json';
import { publicVacancyDescription } from '@/lib/public-vacancy-description';
import {
  EMPLOYER_APPROVED_COMPANIES,
  EMPLOYER_APPROVED_JOBS,
  getEmployerApproval,
} from '@/lib/seo/employerApproved';

// Public anonymous-read snapshot from September 30, 2026. Approval provenance
// is the separate owner attestation in employerApproved.ts, not this fixture.
const candidates = observedJobs.map((job) => ({
  id: job.id,
  companyId: job.company_id,
  companyName: job.company.company_name,
  title: job.title,
  job,
}));
const originalApprovals = { ...EMPLOYER_APPROVED_JOBS };
const originalCompanyApprovals = { ...EMPLOYER_APPROVED_COMPANIES };

function makeJob(candidate = candidates[0]) {
  return {
    ...candidate.job,
    salary_type: null as SalaryType | null,
    salary_min: null as number | null,
    salary_max: null as number | null,
    expires_at: null as string | null,
    company: {
      ...candidate.job.company,
      user_id: 'synthetic-placeholder-owner',
      logo_url: null,
      description: null,
      industry: null,
      is_verified: false,
    },
  };
}

const db = vi.hoisted(() => ({ job: null as ReturnType<typeof makeJob> | null, error: null as Error | null }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('Not found'); }, useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: null } }) },
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: db.job, error: db.error }) }) }) }),
}) }));

async function pageHtml() {
  return renderToStaticMarkup(await JobDetailPage({ params: Promise.resolve({ id: db.job?.id ?? 'missing-job' }) }));
}

async function schemas() {
  const html = await pageHtml();
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-30T20:10:00Z'));
  db.job = makeJob();
  db.error = null;
});
afterEach(() => {
  Object.assign(EMPLOYER_APPROVED_JOBS, originalApprovals);
  Object.assign(EMPLOYER_APPROVED_COMPANIES, originalCompanyApprovals);
  vi.useRealTimers();
});

describe('salary pay periods', () => {
  it.each([
    ['hourly', '/hr', 'per hour', 'HOUR'],
    ['weekly', '/wk', 'per week', 'WEEK'],
    ['biweekly', '/2wk', 'per two weeks', undefined],
    ['monthly', '/mo', 'per month', 'MONTH'],
    ['annually', '/yr', 'per year', 'YEAR'],
    [null, '', '', undefined],
  ] as const)('renders %s pay consistently in cards, details, and structured data', async (period, suffix, phrase, unit) => {
    db.job!.salary_min = 25;
    db.job!.salary_visible = true;
    db.job!.salary_type = period;
    const card = renderToStaticMarkup(<JobCard job={{ ...db.job!, company_name: db.job!.company.company_name }} />);
    expect(card).toContain('From EC$25');
    if (suffix) expect(card).toContain(suffix);
    else expect(card).not.toContain('/mo');
    const pane = renderToStaticMarkup(await JobDetailPane({ jobId: db.job!.id, backHref: '/jobs' }));
    for (const html of [pane, await pageHtml()]) {
      expect(html).toContain('25');
      if (phrase) expect(html).toContain(phrase);
      else expect(html).not.toContain('per month');
    }
    const salary = (await schemas())[0].baseSalary;
    expect(salary).toMatchObject({ currency: 'XCD', value: { value: 25 } });
    if (unit) expect(salary.value.unitText).toBe(unit);
    else expect(salary.value).not.toHaveProperty('unitText');
    db.job!.salary_visible = false;
    expect((await schemas())[0]).not.toHaveProperty('baseSalary');
  });
});

describe('job location fallback', () => {
  it('uses the company address in JobPosting and on the page when the job has no location', async () => {
    const job = makeJob(candidates[1]);
    db.job = { ...job, location: null, company: { ...job.company, location: 'English Harbour, Antigua' } };
    const data = await schemas();
    expect(data[0].jobLocation.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'English Harbour',
      addressRegion: 'Saint Paul',
      addressCountry: 'AG',
    });
    expect(data[0].jobLocation.address).not.toHaveProperty('streetAddress');
    expect(data[0].jobLocation.address).not.toHaveProperty('postalCode');
    const html = await pageHtml();
    expect(html).toContain('English Harbour, Antigua');
    expect(html).not.toContain('Location not provided');
  });

  it('prefers the job location over the company address', async () => {
    const job = makeJob(candidates[1]);
    db.job = { ...job, location: "Crabb's Peninsula, Antigua" as unknown as null, company: { ...job.company, location: 'English Harbour, Antigua' } };
    expect((await schemas())[0].jobLocation.address.addressLocality).toBe("Crabb's Peninsula");
    expect((await schemas())[0].jobLocation.address.addressRegion).toBe('Saint Peter');
  });

  it('omits the locality and says so when neither is recorded', async () => {
    const job = makeJob(candidates[1]);
    db.job = { ...job, location: null, company: { ...job.company, location: '' } };
    expect((await schemas())[0].jobLocation.address).not.toHaveProperty('addressLocality');
    expect((await schemas())[0].jobLocation.address).not.toHaveProperty('addressRegion');
    expect(await pageHtml()).toContain('Location not provided');
  });
});

describe.each(candidates)('$companyName owner-attested approval', (candidate) => {
  it('removes JobPosting when both vacancy and company approval are revoked', async () => {
    db.job = makeJob(candidate);
    delete EMPLOYER_APPROVED_JOBS[candidate.id];
    delete EMPLOYER_APPROVED_COMPANIES[candidate.companyId];
    expect(getEmployerApproval(candidate.companyId, candidate.id)).toBeNull();
    expect((await schemas()).map((schema) => schema['@type'])).toEqual(['BreadcrumbList']);
    expect(await pageHtml()).toContain('Sign In to Apply');
  });

  it('emits accurate JobPosting in server HTML for the owner-attested vacancy', async () => {
    db.job = makeJob(candidate);
    const data = await schemas();
    expect(data.map((schema) => schema['@type'])).toEqual(['JobPosting', 'BreadcrumbList']);
    expect(data[0]).toMatchObject({
      identifier: { value: candidate.id },
      title: candidate.title,
      datePosted: db.job.created_at,
      hiringOrganization: { name: candidate.companyName },
      employmentType: 'FULL_TIME',
      jobLocation: { address: {
        addressCountry: 'AG',
        addressLocality: candidate.job.company.location.replace(', Antigua', ''),
      } },
    });
    const description = document.createElement('div');
    description.innerHTML = data[0].description;
    const expectedDescription = publicVacancyDescription(candidate.job);
    expect(description.textContent!.replace(/\s/g, '')).toBe(expectedDescription.replace(/\s/g, ''));
    expect(data[0].description).toContain('<p>');
    expect(data[0]).not.toHaveProperty('baseSalary');
    expect(data[0].validThrough).toBe(EMPLOYER_APPROVED_JOBS[candidate.id].validThrough);
    expect(EMPLOYER_APPROVED_JOBS[candidate.id]).toMatchObject({
      attestedOn: '2026-09-30',
      evidenceReference: 'owner-attestation:2026-09-30:Sentinel_cace3b51c42c81919512b87c905bc49a',
    });
    expect(data[0].datePosted).not.toBe(EMPLOYER_APPROVED_JOBS[candidate.id].attestedOn);
  });

  it('authorizes another or future vacancy under the explicit company-wide approval', async () => {
    db.job = { ...makeJob(candidate), id: 'synthetic-other-vacancy' };
    expect(getEmployerApproval(candidate.companyId)).toMatchObject({
      companyName: candidate.companyName,
      approvedOn: '2026-09-30',
    });
    expect((await schemas()).map((schema) => schema['@type'])).toEqual(['JobPosting', 'BreadcrumbList']);
    expect((await schemas())[0]).not.toHaveProperty('validThrough');
  });

  it('falls back to company-wide approval when vacancy-specific permission is removed', async () => {
    db.job = makeJob(candidate);
    delete EMPLOYER_APPROVED_JOBS[candidate.id];
    expect(getEmployerApproval(candidate.companyId, candidate.id)).toBe(EMPLOYER_APPROVED_COMPANIES[candidate.companyId]);
    expect((await schemas())[0]['@type']).toBe('JobPosting');
  });

  it('keeps vacancy-only permission scoped if company-wide approval is revoked, including after an owner change', async () => {
    db.job = makeJob(candidate);
    delete EMPLOYER_APPROVED_COMPANIES[candidate.companyId];
    expect((await schemas())[0]['@type']).toBe('JobPosting');
    db.job.id = 'synthetic-other-vacancy';
    db.job.company.user_id = 'synthetic-claiming-employer';
    expect(getEmployerApproval(candidate.companyId, db.job.id)).toBeNull();
    expect((await schemas()).map((schema) => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not authorize the same job id after reassignment to another company', async () => {
    db.job = makeJob(candidate);
    db.job.company_id = 'synthetic-other-company';
    db.job.company.id = db.job.company_id;
    expect((await schemas()).map((schema) => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('retains vacancy and company permission after the company owner changes', async () => {
    db.job = makeJob(candidate);
    db.job.company.user_id = 'synthetic-claiming-employer';
    expect((await schemas())[0]['@type']).toBe('JobPosting');
    db.job.id = 'synthetic-other-existing-vacancy';
    expect((await schemas())[0]['@type']).toBe('JobPosting');
  });
});

it('keeps legitimate self-posted jobs eligible without an approval entry', async () => {
  db.job!.id = 'synthetic-self-posted-job';
  db.job!.company_id = 'synthetic-self-posting-company';
  db.job!.company.id = db.job!.company_id;
  db.job!.posted_by_admin = false;
  expect((await schemas())[0]['@type']).toBe('JobPosting');
});

it('maps a stored St john\'s Antigua location without a street or postal code', async () => {
  db.job!.id = 'synthetic-self-posted-job';
  db.job!.company_id = 'synthetic-self-posting-company';
  db.job!.company.id = db.job!.company_id;
  db.job!.posted_by_admin = false;
  db.job!.location = "St john's Antigua" as unknown as null;
  db.job!.company.location = 'Antigua';
  db.job!.salary_min = null;
  db.job!.salary_max = null;
  db.job!.expires_at = null;
  const address = (await schemas())[0].jobLocation.address;
  expect(address).toEqual({
    '@type': 'PostalAddress',
    addressLocality: "St john's",
    addressRegion: 'Saint John',
    addressCountry: 'AG',
  });
  expect(address).not.toHaveProperty('streetAddress');
  expect(address).not.toHaveProperty('postalCode');
  expect((await schemas())[0]).not.toHaveProperty('baseSalary');
  expect((await schemas())[0]).not.toHaveProperty('validThrough');
});

it('blocks unapproved imports even when the admin flag is false', async () => {
  delete EMPLOYER_APPROVED_JOBS[db.job!.id];
  delete EMPLOYER_APPROVED_COMPANIES[db.job!.company_id];
  db.job!.posted_by_admin = false;
  db.job!.description += '\nImported by JobLink from a public job post';
  expect((await schemas()).map((schema) => schema['@type'])).toEqual(['BreadcrumbList']);
  Object.assign(EMPLOYER_APPROVED_JOBS, originalApprovals);
  Object.assign(EMPLOYER_APPROVED_COMPANIES, originalCompanyApprovals);
  expect((await schemas())[0]['@type']).toBe('JobPosting');
});

it('keeps Top Bun company-wide approval and its visible/schema part-time correction', async () => {
  db.job!.id = 'e03a2b8c-f69b-42bb-bc43-13a5d0917291';
  db.job!.company_id = '362300b7-c0c5-4c2e-a9f6-6fe79f187e71';
  db.job!.company.id = db.job!.company_id;
  db.job!.company.company_name = 'Top Bun Antigua';
  db.job!.title = 'Cook (Part time, Saturday only)';
  expect((await schemas())[0].employmentType).toBe('PART_TIME');
  expect(await pageHtml()).toContain('Part Time');
  db.job!.id = 'synthetic-another-top-bun-vacancy';
  expect((await schemas())[0].employmentType).toBe('FULL_TIME');
});

it.each(['closed', 'pending_approval', 'expired'])('returns notFound for a %s job despite approval', async (status) => {
  db.job!.status = status;
  await expect(pageHtml()).rejects.toThrow('Not found');
});

it.each(['2026-09-30T20:09:59Z', '2026-09-30T20:10:00Z'])('keeps the page and Apply when stored deadline %s is reached, but omits JobPosting', async (expiresAt) => {
  db.job!.expires_at = expiresAt;
  const before = structuredClone(db.job);
  const html = await pageHtml();
  expect(html).toContain('Sign In to Apply');
  expect(html).not.toContain('Expires');
  expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  const metadata = await generateMetadata({ params: Promise.resolve({ id: db.job!.id }) });
  expect(metadata.title).not.toEqual({ absolute: 'Job Not Found | JobLink' });
  expect(db.job).toEqual(before);
});

it('retains an actual stored future deadline without inventing one', async () => {
  db.job = makeJob(candidates[1]);
  db.job.expires_at = '2026-10-20T12:00:00Z';
  const before = structuredClone(db.job);
  expect((await schemas())[0].validThrough).toBe('2026-10-20T12:00:00.000Z');
  expect(await pageHtml()).not.toContain('Expires');
  expect(db.job).toEqual(before);
});

it('does not emit JobPosting without a hiring organization name', async () => {
  db.job!.company.company_name = '';
  expect((await schemas()).map((schema) => schema['@type'])).toEqual(['BreadcrumbList']);
});

it.each(['Application deadline: October 30, 2026.', '', ' \n '])('keeps the page and Apply but omits JobPosting when the public description is empty: %j', async description => {
  db.job!.description = description;
  const before = structuredClone(db.job);
  const html = await pageHtml();
  expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  expect(html).toContain(db.job!.title);
  expect(html).toContain('Sign In to Apply');
  expect(html).not.toContain('Application deadline');
  expect(db.job).toEqual(before);
});

it('returns notFound for a missing listing', async () => {
  db.job = null;
  await expect(pageHtml()).rejects.toThrow('Not found');
});

it.each([null, undefined, '', 'constructor', '__proto__', 'toString'])('rejects missing or inherited company key %s', (companyId) => {
  expect(getEmployerApproval(companyId, candidates[0].id)).toBeNull();
});

it.each([null, undefined, '', 'constructor', '__proto__', 'toString'])('does not mistake missing or inherited vacancy key %s for vacancy permission', (jobId) => {
  expect(getEmployerApproval(candidates[0].companyId, jobId)).toBe(EMPLOYER_APPROVED_COMPANIES[candidates[0].companyId]);
  expect(getEmployerApproval('synthetic-unapproved-company', jobId)).toBeNull();
});

it('retains Nobu Barbuda company-wide approval as explicitly owner-attested', () => {
  expect(getEmployerApproval('9fde7fc7-70b3-4354-9d11-d520f4ec09f9', 'synthetic-nobu-vacancy')).toEqual({
    companyName: 'Nobu Barbuda',
    approvedOn: '2026-10-05',
  });
});

it.each([
  ['2026-10-29T03:59:59.999Z', true],
  ['2026-10-29T04:00:00.000Z', false],
  ['2026-10-30T12:00:00.000Z', false],
] as const)('retires Woodstock markup at its date-only Antigua deadline: %s', async (now, eligible) => {
  vi.setSystemTime(new Date(now));
  db.job = makeJob(candidates[1]);
  const data = await schemas();
  expect(data.some((schema) => schema['@type'] === 'JobPosting')).toBe(eligible);
  expect(data.some((schema) => schema['@type'] === 'BreadcrumbList')).toBe(true);
  expect(await pageHtml()).not.toContain('Apply before: 29 October 2026');
  expect(await pageHtml()).toContain('Sign In to Apply');
  expect(db.job.description).toContain('Apply before: 29 October 2026');
});

it('does not impose Woodstock\'s deadline on MOfit', async () => {
  vi.setSystemTime(new Date('2026-10-30T12:00:00Z'));
  expect((await schemas())[0]['@type']).toBe('JobPosting');
  expect((await schemas())[0]).not.toHaveProperty('validThrough');
});


it.each([
  ['2026-10-03T03:59:59.999Z', true],
  ['2026-10-04T03:59:59.999Z', true],
  ['2026-10-04T04:00:00.000Z', false],
  ['2026-10-10T04:00:00.000Z', false],
] as const)('limits Top Bun Google markup to its public deadline and closes the page after it: %s', async (now, eligible) => {
  vi.setSystemTime(new Date(now));
  db.job!.id = 'e03a2b8c-f69b-42bb-bc43-13a5d0917291';
  db.job!.company_id = '362300b7-c0c5-4c2e-a9f6-6fe79f187e71';
  db.job!.company.id = db.job!.company_id;
  db.job!.company.company_name = 'Top Bun Antigua';
  db.job!.title = 'Cook (Part time, Saturday only)';
  db.job!.description = 'Cook on Saturdays only. Application deadline: October 3, 2026.';
  const before = structuredClone(db.job);
  const data = await schemas();
  expect(data.some(schema => schema['@type'] === 'JobPosting')).toBe(eligible);
  expect(data.some(schema => schema['@type'] === 'BreadcrumbList')).toBe(true);
  if (eligible) expect(data[0]).toMatchObject({ validThrough: '2026-10-03', employmentType: 'PART_TIME' });
  const html = await pageHtml();
  expect(html).not.toContain('Application deadline: October 3, 2026.');
  expect(html).toContain('Cook on Saturdays only.');
  if (eligible) expect(html).toContain('Sign In to Apply');
  else {
    expect(html).toContain('This job is no longer available');
    expect(html).not.toContain('Sign In to Apply');
  }
  expect(html).toContain('Part Time');
  expect(db.job).toEqual(before);
});

it.each([
  'Application deadline: October 3, 2026.',
  'Apply before: 29 October 2026',
  'Application deadline: 30 October 2026.',
  'Applications close October 30, 2026.',
])('keeps the deadline out of visible text and metadata, and redacts emails only in JobPosting: %s', async deadline => {
  db.job!.description = `Work Saturdays, 8am–4pm.\n\n${deadline}\n\nEmail office@example.com to apply.`;
  const before = structuredClone(db.job);
  const expected = 'Work Saturdays, 8am–4pm.\n\nEmail office@example.com to apply.';
  const html = await pageHtml();
  const page = document.createElement('div');
  page.innerHTML = html;
  expect(page.querySelector('.whitespace-pre-wrap')?.textContent).toBe(expected);
  expect(html).not.toContain(deadline);
  const schema = (await schemas()).find(schema => schema['@type'] === 'JobPosting');
  expect(schema.description).toBe('<p>Work Saturdays, 8am–4pm.</p><p>Email [redacted] to apply.</p>');
  expect(schema.description).not.toContain('office@example.com');
  const metadata = await generateMetadata({ params: Promise.resolve({ id: db.job!.id }) });
  expect(metadata.description).toContain(expected.replace(/\s+/g, ' '));
  expect(metadata.description).not.toContain(deadline);
  expect(db.job).toEqual(before);
});

it('does not impose the Top Bun deadline on another company or vacancy', async () => {
  vi.setSystemTime(new Date('2026-10-10T04:00:00Z'));
  db.job!.company_id = '362300b7-c0c5-4c2e-a9f6-6fe79f187e71';
  db.job!.company.id = db.job!.company_id;
  db.job!.id = 'synthetic-another-top-bun-vacancy';
  expect((await schemas())[0]['@type']).toBe('JobPosting');
  expect((await schemas())[0]).not.toHaveProperty('validThrough');
  db.job!.id = 'e03a2b8c-f69b-42bb-bc43-13a5d0917291';
  db.job!.company_id = candidates[0].companyId;
  db.job!.company.id = db.job!.company_id;
  expect((await schemas())[0]['@type']).toBe('JobPosting');
  expect((await schemas())[0]).not.toHaveProperty('validThrough');
});

describe.each([
  ['ade78a5c-e0f6-4f5f-8008-117d7a4b96ee', '1b68107a-228a-4e97-b047-d4c14bd730ef', 'Shhatterr Shack Rage Room', 'Application deadline: 30 October 2026.', '2026-10-08', true],
  ['d4fdb396-a0b0-427d-aae0-ed756274375e', '42e58a5e-3f56-4f2b-b829-b9b335d45b81', 'Food Brokerage Services Ltd.', 'Applications close October 30, 2026.', '2026-10-09', false],
])('%s vacancy-scoped approval with a preserved deadline', (jobId, companyId, companyName, deadline, attestedOn, unconfirmed) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-12T12:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.job_type = 'full_time';
    db.job!.description = `Assist customers. ${deadline}`;
  });
  it('emits JobPosting for only the recorded vacancy with its date-only deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({ companyId, attestedOn });
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, validThrough: '2026-10-30', directApply: false });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(unconfirmed ? true : undefined);
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema.description).not.toContain(deadline);
    const html = await pageHtml();
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain(deadline);
    expect(db.job).toEqual(before);
  });
  it('retires the markup after the Antigua deadline date', async () => {
    vi.setSystemTime(new Date('2026-10-31T05:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

describe('Star Times Driver Guide vacancy-scoped approval', () => {
  const companyId = 'e9703c50-bfef-41fb-99f1-5ba9387418c2';
  const jobId = '232f9e93-d28c-4e8b-bdb5-3c85093e61d6';
  beforeEach(() => {
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = 'Star Times Adventure Tours';
    db.job!.title = 'Driver Guide';
  });
  it('authorizes only the recorded vacancy and emits the stored full-time type', async () => {
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-06', employmentTypeUnconfirmed: true,
      evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/25',
    });
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
  });
  it('excludes other current and future Star Times imports', async () => {
    db.job!.id = 'synthetic-other-star-times-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('emits the stored job type while the older uncertainty flag stays set', async () => {
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    const cases = [
      ['full_time', 'FULL_TIME'],
      ['part_time', 'PART_TIME'],
      ['contract', 'CONTRACTOR'],
      ['temporary', 'TEMPORARY'],
      ['internship', 'INTERN'],
      ['seasonal', 'TEMPORARY'],
    ] as const;
    for (const [stored, schemaType] of cases) {
      (db.job as { job_type: string }).job_type = stored;
      expect((await schemas())[0].employmentType).toBe(schemaType);
    }
    (db.job as { job_type: string }).job_type = '';
    expect((await schemas())[0]).not.toHaveProperty('employmentType');
    (db.job as { job_type: string }).job_type = 'unknown';
    expect((await schemas())[0]).not.toHaveProperty('employmentType');
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
  });
});

describe.each([
  ['03aeffa0-f680-46b2-b5eb-ea3891d0ce44', '6b354ee5-ff32-44b3-a5c8-29f73650b51a', 'Street Blends', 'Barista Prep Assistants', undefined],
  ['40b28447-7653-4646-bc21-b8f0653d9409', '22a1fd24-ef01-4b55-8043-1cdca65bc25c', 'Hermitage Bay', 'Line Cook', undefined],
])('%s October 12 vacancy-scoped approval', (jobId, companyId, companyName, title, validThrough) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-12T22:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-12', employmentTypeUnconfirmed: true,
      evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/41',
    });
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    if (validThrough) expect(schema.validThrough).toBe(validThrough);
    else expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  if (validThrough) {
    it('retires the markup after the Antigua deadline date', async () => {
      vi.setSystemTime(new Date('2026-10-16T05:00:00Z'));
      expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
    });
  }
});

describe.each([
  ['97fec756-f008-4409-8e77-155a334d6f43', 'Chef de Partie'],
  ['ddcfe8d3-f258-4447-9161-08e224a1a81a', 'Jr. Sous Chef'],
])('Hermitage Bay %s October 13 vacancy-scoped approval', (jobId, title) => {
  const companyId = '22a1fd24-ef01-4b55-8043-1cdca65bc25c';
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-13T20:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = 'Hermitage Bay';
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting with the confirmed employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-13', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/45',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false, employmentType: 'FULL_TIME' });
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

describe.each([
  ['7181a600-df8e-45dd-b8d1-a0e910c1f494', '8b95a031-0ce5-4e2d-9087-fda18d2ccc7c', 'Seagull Inflatables', 'Operations & Admin Coordinator', undefined, false],
  ['66737b60-cf1a-4fd0-980c-14f1c9412923', 'ea87a75a-dece-4fd6-afa7-64efbd51a88d', "Antigua's Donkey Sanctuary", 'Team Member (Visitor Services & Gift Shop)', undefined, true],
])('%s October 14 vacancy-scoped approval', (jobId, companyId, companyName, title, validThrough, unconfirmed) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-15T14:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the right employment type and deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-14', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/55',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(unconfirmed ? true : undefined);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    if (validThrough) expect(schema.validThrough).toBe(validThrough);
    else expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  if (validThrough) {
    it('retires the markup after the Antigua deadline date', async () => {
      vi.setSystemTime(new Date('2026-10-19T05:00:00Z'));
      expect((await schemas()).map(schema => schema['@type'])).not.toContain('JobPosting');
    });
  }
});

describe.each([
  ['c38baf47-a23c-4908-b2ed-c80163d6b06d', 'Experienced Chef (Nights)'],
  ['ab781b7c-5c68-404f-bb7c-479a8b58264f', 'Kitchen Staff (Nights)'],
])('%s October 15 Trappas vacancy-scoped approval', (jobId, title) => {
  const companyId = 'a528f079-6706-4e64-a351-eabcc47359f4';
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-16T14:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = 'Trappas Restaurant and Bar';
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-15', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/65',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe('7bd1f5b0-4da5-4177-b4c5-3cacc65b904b October 16 North Sound Brewery vacancy-scoped approval', () => {
  const jobId = '7bd1f5b0-4da5-4177-b4c5-3cacc65b904b';
  const companyId = '07533d6c-77cc-4e6e-bdde-14d4fd3923a9';
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-16T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = 'North Sound Brewery (Antigua Distillery)';
    db.job!.title = 'Brewmaster';
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with FULL_TIME and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-16', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/67',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live after October 16 because the owner removed the deadline and no closure is recorded', async () => {
    vi.setSystemTime(new Date('2026-10-17T05:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe('e080f894-4e7f-48b7-b39a-1a274f52fd97 October 16 Super Service Center vacancy-scoped approval', () => {
  const jobId = 'e080f894-4e7f-48b7-b39a-1a274f52fd97';
  const companyId = '4b3ecdcd-01cc-4b67-8756-dc0247a04473';
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-16T20:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = 'Super Service Center';
    db.job!.title = 'Tire Technician';
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-16', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/70',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe("cead1cc1-636b-438b-9c8a-bd39fd02c045 October 16 The Tailor's Daughter vacancy-scoped approval", () => {
  const jobId = 'cead1cc1-636b-438b-9c8a-bd39fd02c045';
  const companyId = 'bda01a15-de79-41fc-b10e-5c4126115860';
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-17T03:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = "The Tailor's Daughter Inc.";
    db.job!.title = 'Part-Time Retail Sales Associate';
    db.job!.job_type = 'part_time';
  });
  it('emits JobPosting for only the recorded vacancy with PART_TIME and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn: '2026-10-16', evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/71',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('PART_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe.each([
  ['03aeffa0-f680-46b2-b5eb-ea3891d0ce44', '6b354ee5-ff32-44b3-a5c8-29f73650b51a', 'Street Blends', 'Barista Prep Assistants'],
  ['7181a600-df8e-45dd-b8d1-a0e910c1f494', '8b95a031-0ce5-4e2d-9087-fda18d2ccc7c', 'Seagull Inflatables', 'Operations & Admin Coordinator'],
])('%s keeps JobPosting after its old public deadline (no automatic closing)', (jobId, companyId, companyName, title) => {
  beforeEach(() => {
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it.each(['2026-10-19T13:00:00Z', '2027-03-01T14:00:00Z'])('emits JobPosting without validThrough at %s', async now => {
    vi.setSystemTime(new Date(now));
    const schema = (await schemas()).find(entry => entry['@type'] === 'JobPosting');
    expect(schema).toMatchObject({ identifier: { value: jobId } });
    expect(schema).not.toHaveProperty('validThrough');
  });
});

describe.each([
  ['d00f5ff5-29cf-4110-9828-a2f84e49245f', '5d2c7dd8-7ff7-4dea-a3c7-22f81cf04eb3', 'The Massage Goddess', 'Nail Technician', '2026-10-19', true],
  ['e81d3a56-c9fe-42dd-99ab-a35398398582', 'd3c66ca7-9066-4f4a-a87c-a307b9d63ab5', 'ELand Courier Services', 'Driver/Office Assistant', '2026-10-17', false],
])('%s October 17–19 vacancy-scoped approval', (jobId, companyId, companyName, title, attestedOn, unconfirmed) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-10-19T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the right employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn, evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/76',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(unconfirmed ? true : undefined);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(await pageHtml()).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other current and future vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe.each([
  ["0f309f2c-015e-4317-a127-0fb35602c5cd", "4f1f3752-7453-40d1-bf45-853d1264cba5", "Crab Hole Liquors Antigua", "Cashier", "2026-10-26"],
  ["89d89568-533e-4578-bdc6-d7ecd32e9af6", "4f1f3752-7453-40d1-bf45-853d1264cba5", "Crab Hole Liquors Antigua", "Shelfpacker", "2026-10-26"],
  ["d1c6f9db-534b-44c6-85aa-5fd3042e4d92", "4f1f3752-7453-40d1-bf45-853d1264cba5", "Crab Hole Liquors Antigua", "Retail Sales Associate", "2026-10-26"],
  ["ea373994-ba6d-466a-8fc7-d7c636c1278a", "4f1f3752-7453-40d1-bf45-853d1264cba5", "Crab Hole Liquors Antigua", "Merchandising Specialist", "2026-10-26"],
  ["21b4965b-27a8-4a6c-a93a-c1bcf9ad08c5", "68fada5b-040a-4c46-ba37-245c37f1bef9", "CMW Enterprise", "Italian-Speaking Tour Guide", "2026-10-28"],
  ["2322e19f-df88-4daa-aebf-73e6df279a7f", "c22443ac-bdb9-4702-81dd-9783ec08dd23", "Salt & Sun Antigua", "Café Assistants", "2026-10-23"],
  ["2a9263d9-3dd7-4361-b4a8-9c0411f41cb7", "86f178fc-7b3d-48cb-aa25-19bfd6d55d4b", "Leianna's Bar Restaurant and Jazz Lounge", "Experienced Chef", "2026-10-24"],
  ["2f7f41ac-cfc3-4503-8d74-abdbe83dc469", "86f178fc-7b3d-48cb-aa25-19bfd6d55d4b", "Leianna's Bar Restaurant and Jazz Lounge", "Experienced Bartender", "2026-10-24"],
  ["6fa21ae1-82d9-4657-999c-3aaa794e82ce", "86f178fc-7b3d-48cb-aa25-19bfd6d55d4b", "Leianna's Bar Restaurant and Jazz Lounge", "Line Cook", "2026-10-24"],
  ["67fb31e8-fa90-4238-ab9d-1d09007d30f3", "8f39a6e7-bcc5-4dca-ac72-9d2a4222edd3", "Hamam Spa", "Spa Attendant", "2026-10-21"],
  ["7018747d-7e04-4328-9d22-2b3ea59bcc67", "97537be2-d7e4-479f-9d7e-7682ade82a59", "Dove Cove Comfort Suites", "Housekeeper", "2026-10-21"],
  ["74e0d726-fd41-4071-84fe-ac75b49f3342", "97537be2-d7e4-479f-9d7e-7682ade82a59", "Dove Cove Comfort Suites", "Handyman", "2026-10-21"],
  ["fe95bdf0-1745-41b2-bd27-03b6025b3473", "fab263c5-baf0-48db-88de-276172542634", "Premier Cru", "Sales Associate", "2026-10-28"],
])('%s November 3 vacancy-scoped approval (Nov 3 batch)', (jobId, companyId, companyName, title, attestedOn) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-03T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn, evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/120',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(db.job).toEqual(before);
  });
  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe.each([
  ["03cdd5df-68aa-4463-a367-04ccd83753ea", "eda48543-634b-4687-9947-3aa970d46e97", "COLIBRI", "Chef de Partie", "2026-10-28"],
  ["4f55fb36-11b3-4f25-92b5-cb0bec5072e5", "eda48543-634b-4687-9947-3aa970d46e97", "COLIBRI", "Receptionist", "2026-10-28"],
  ["94783ec0-1666-46c8-8269-2dda50f59de6", "eda48543-634b-4687-9947-3aa970d46e97", "COLIBRI", "Waitstaff", "2026-10-28"],
])('%s November 3 vacancy-scoped approval (COLIBRI)', (jobId, companyId, companyName, title, attestedOn) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-03T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, attestedOn, evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/120',
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({ '@type': 'JobPosting', identifier: { value: jobId }, directApply: false });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(db.job).toEqual(before);
  });
  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

const NOVEMBER_ALLOWLIST_PR = 'https://github.com/jujulaville8-droid/JobLink/pull/122';

describe.each([
  ['263be015-34e7-48aa-81ec-8e6ee8f5fc62', '67d73b3c-085c-497d-b790-8144f8e2d786', 'Hawksbill Resort', 'Beach Attendants', '2026-11-05'],
  ['39ffda6c-e9c3-4e43-94cd-3b1ba59ca2c6', '67d73b3c-085c-497d-b790-8144f8e2d786', 'Hawksbill Resort', 'Bartenders', '2026-11-05'],
  ['8260775d-9740-42ba-9f40-dfc87cf0bfbd', '67d73b3c-085c-497d-b790-8144f8e2d786', 'Hawksbill Resort', 'Servers', '2026-11-05'],
  ['95db04ec-fd9e-44d2-881d-385e64c3580b', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Customer Service Staff', '2026-11-04'],
  ['e5e07984-4043-4a8c-a065-a99c381e4e5f', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Cooks', '2026-11-04'],
  ['fb165818-e344-46b5-a3cd-c7e64d196523', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Barista/Bartender', '2026-11-04'],
  ['e60b9e69-cfdb-4edb-b7b6-e21e22bb24f2', '7b03f6f7-50d6-4391-b189-dd983c32f4b0', 'Progressive Vision', 'Optometric Technician', '2026-11-06'],
])('%s November 6 vacancy-scoped allowlist', (jobId, companyId, companyName, title, attestedOn) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-07T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
    db.job!.description = 'Hiring for this vacancy.';
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-03T15:00:00.000Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn, evidenceReference: NOVEMBER_ALLOWLIST_PR,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting', identifier: { value: jobId }, directApply: false, datePosted: before!.created_at,
    });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema.datePosted).not.toBe(attestedOn);
    const html = await pageHtml();
    const page = document.createElement('div');
    page.innerHTML = html;
    expect(page.querySelector('.whitespace-pre-wrap')?.textContent).toBe(before!.description);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

describe('November 6 allowlist leaves retired approvals and the ELand exclusion alone', () => {
  it('does not rewrite Shhatterr, Food Brokerage or Woodstock approvals', () => {
    expect(EMPLOYER_APPROVED_JOBS['ade78a5c-e0f6-4f5f-8008-117d7a4b96ee']).toMatchObject({
      companyId: '1b68107a-228a-4e97-b047-d4c14bd730ef',
      attestedOn: '2026-10-08',
      evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/38',
      employmentTypeUnconfirmed: true,
    });
    expect(EMPLOYER_APPROVED_JOBS['ade78a5c-e0f6-4f5f-8008-117d7a4b96ee'].validThrough).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS['d4fdb396-a0b0-427d-aae0-ed756274375e']).toMatchObject({
      companyId: '42e58a5e-3f56-4f2b-b829-b9b335d45b81',
      attestedOn: '2026-10-09',
      evidenceReference: 'https://github.com/jujulaville8-droid/JobLink/pull/38',
    });
    expect(EMPLOYER_APPROVED_JOBS['d4fdb396-a0b0-427d-aae0-ed756274375e'].validThrough).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS['d4fdb396-a0b0-427d-aae0-ed756274375e'].employmentTypeUnconfirmed).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS['bb1b011d-4e5c-4005-81b6-bc70c48acf4f']).toMatchObject({
      companyId: '6dde0e9d-e04a-4d95-a9d3-50fa9ffcc961',
      attestedOn: '2026-09-30',
      evidenceReference: 'owner-attestation:2026-09-30:Sentinel_cace3b51c42c81919512b87c905bc49a',
      validThrough: '2026-10-29',
    });
  });

  it('does not allowlist the ELand General Manager vacancy', () => {
    expect(EMPLOYER_APPROVED_JOBS).not.toHaveProperty('46e9e1c1-eb64-46cc-bf38-af6b84e0910b');
    expect(getEmployerApproval('d3c66ca7-9066-4f4a-a87c-a307b9d63ab5', '46e9e1c1-eb64-46cc-bf38-af6b84e0910b')).toBeNull();
  });
});

describe.each([
  ['03cdd5df-68aa-4463-a367-04ccd83753ea', 'eda48543-634b-4687-9947-3aa970d46e97', 'COLIBRI', 'Chef de Partie', 'info@colibriantigua.com'],
  ['21b4965b-27a8-4a6c-a93a-c1bcf9ad08c5', '68fada5b-040a-4c46-ba37-245c37f1bef9', 'CMW Enterprise', 'Italian-Speaking Tour Guide', 'touraroundantigua@gmail.com'],
  ['7018747d-7e04-4328-9d22-2b3ea59bcc67', '97537be2-d7e4-479f-9d7e-7682ade82a59', 'Dove Cove Comfort Suites', 'Housekeeper', 'info@dovecoveantigua.com'],
  ['74e0d726-fd41-4071-84fe-ac75b49f3342', '97537be2-d7e4-479f-9d7e-7682ade82a59', 'Dove Cove Comfort Suites', 'Handyman', 'info@dovecoveantigua.com'],
  ['95db04ec-fd9e-44d2-881d-385e64c3580b', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Customer Service Staff', 'friesguys268@gmail.com'],
  ['e5e07984-4043-4a8c-a065-a99c381e4e5f', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Cooks', 'friesguys268@gmail.com'],
  ['fb165818-e344-46b5-a3cd-c7e64d196523', '6299b0b2-c4be-4499-9d4c-435d28775729', 'Fries Guys & The Side Café', 'Barista/Bartender', 'friesguys268@gmail.com'],
])('redacts %s from JobPosting only', (jobId, companyId, companyName, title, email) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-07T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
    db.job!.posted_by_admin = true;
    db.job!.status = 'active';
    db.job!.description = `How to apply: email ${email}`;
    db.job!.salary_min = 1800;
    db.job!.salary_max = 2200;
    db.job!.expires_at = null;
  });

  it('keeps the address on the page, in metadata and in the stored listing', async () => {
    const before = structuredClone(db.job);
    const html = await pageHtml();
    const page = document.createElement('div');
    page.innerHTML = html;
    expect(page.querySelector('.whitespace-pre-wrap')?.textContent).toBe(before!.description);
    const pane = renderToStaticMarkup(await JobDetailPane({ jobId, backHref: '/jobs' }));
    expect(pane).toContain(email);
    expect(pane).not.toContain('[redacted]');
    const metadata = await generateMetadata({ params: Promise.resolve({ id: jobId }) });
    expect(metadata.description).toContain(email);
    expect(metadata.description).not.toContain('[redacted]');
    const schema = (await schemas()).find(item => item['@type'] === 'JobPosting');
    expect(schema.description).toBe('<p>How to apply: email [redacted]</p>');
    expect(schema.description).not.toContain(email);
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema.baseSalary.value).toMatchObject({ minValue: 1800, maxValue: 2200 });
    expect(schema.datePosted).toBe(before!.created_at);
    expect(db.job).toEqual(before);
  });
});

describe.each([
  ['0939b9ec-bc7a-4d0b-a9ff-ac9e85026ec0', '0b0f5276-c2ff-4626-9c2c-c4a0222bb46d', 'Tipsy Toast Cafe', 'Bartender / Barista', '2026-11-09', 'owner-direction:2026-11-09', null, "Redcliffe Quay, St. John's, Antigua", "Redcliffe Quay, St. John's", 'Saint John'],
  ['8226ba88-2ba5-46c6-be2f-acf4c429fa5d', '0b0f5276-c2ff-4626-9c2c-c4a0222bb46d', 'Tipsy Toast Cafe', 'Chef / Cook', '2026-11-09', 'owner-direction:2026-11-09', null, "Redcliffe Quay, St. John's, Antigua", "Redcliffe Quay, St. John's", 'Saint John'],
  ['e184e7ee-0499-4e4e-b324-a1f78580fa93', '0b0f5276-c2ff-4626-9c2c-c4a0222bb46d', 'Tipsy Toast Cafe', 'Supervisor (Operations & Guest Experience)', '2026-11-09', 'owner-direction:2026-11-09', null, "Redcliffe Quay, St. John's, Antigua", "Redcliffe Quay, St. John's", 'Saint John'],
  ['defd0a66-f033-41ea-9cb0-119b06a74eac', 'db2a43e0-73d6-45a1-b15e-f29c1a444de2', 'Blends&Bitez', 'Prep Cook', '2026-11-09', 'owner-direction:2026-11-09', null, 'Antigua', null, null],
  ['4708c01a-ccd2-42ee-ad4e-54c3cab98420', '5d2c7dd8-7ff7-4dea-a3c7-22f81cf04eb3', 'The Massage Goddess', 'Certified Esthetician & Nail Technician (Gel Extension Specialist)', '2026-11-09', 'owner-direction:2026-11-09', null, 'Coolidge, Antigua', 'Coolidge', 'Saint George'],
  ['90a1af95-5173-43ce-a5b7-4307814ce881', '08c982be-1421-4657-8394-c168a1f07d61', 'CRISPA Wholesale Distribution Company Ltd.', 'Sales Representative', '2026-10-19', 'https://github.com/jujulaville8-droid/JobLink/pull/97', null, 'Paynters Estate, Antigua', 'Paynters Estate', 'Saint George'],
  ['ef5503e9-45a2-4121-92b7-aec94b440147', '08c982be-1421-4657-8394-c168a1f07d61', 'CRISPA Wholesale Distribution Company Ltd.', 'Office Assistant', '2026-10-19', 'https://github.com/jujulaville8-droid/JobLink/pull/97', 'Paynters Estate', 'Paynters Estate, Antigua', 'Paynters Estate', 'Saint George'],
] as const)('%s November 9 vacancy-scoped allowlist', (jobId, companyId, companyName, title, attestedOn, evidence, jobLocation, companyLocation, locality, region) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-09T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = companyLocation;
    db.job!.title = title;
    db.job!.location = jobLocation as unknown as null;
    db.job!.job_type = 'full_time';
    db.job!.description = `${companyName} is hiring a ${title}.`;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-08T01:05:00.000Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting with country AG, a parish only when the location names one, and no invented salary, deadline or street', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn, evidenceReference: evidence,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: before!.created_at,
      hiringOrganization: { name: companyName },
    });
    expect(schema.jobLocation.address['@type']).toBe('PostalAddress');
    expect(schema.jobLocation.address.addressCountry).toBe('AG');
    if (locality) expect(schema.jobLocation.address.addressLocality).toBe(locality);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressLocality');
    if (region) expect(schema.jobLocation.address.addressRegion).toBe(region);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressRegion');
    expect(schema.jobLocation.address).not.toHaveProperty('streetAddress');
    expect(schema.jobLocation.address).not.toHaveProperty('postalCode');
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema.datePosted).not.toBe(attestedOn);
    const html = await pageHtml();
    expect(html).toContain('Sign In to Apply');
    expect(html).toContain('application/ld+json');
    expect(db.job).toEqual(before);
  });

  it('excludes another vacancy at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

const MAMMA_MIA_ALLOWLIST_PR = 'https://github.com/jujulaville8-droid/JobLink/pull/130';

describe.each([
  ['59c908d2-3c33-4c3d-be61-2a37bce19823', '766725b8-2f44-435c-b93b-4a4122f211f8', 'Mamma Mia Restaurant & Sunset on the Shore', 'Line Chef', '2026-11-11'],
])('%s November 11 vacancy-scoped allowlist', (jobId, companyId, companyName, title, attestedOn) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-11T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.title = title;
    db.job!.job_type = 'full_time';
    db.job!.description = 'Hiring for this vacancy.';
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-10T21:46:04.074Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });
  it('emits JobPosting for only the recorded vacancy with the stored employment type and no deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn, evidenceReference: MAMMA_MIA_ALLOWLIST_PR,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting', identifier: { value: jobId }, directApply: false, datePosted: before!.created_at,
    });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema.datePosted).not.toBe(attestedOn);
    const html = await pageHtml();
    const page = document.createElement('div');
    page.innerHTML = html;
    expect(page.querySelector('.whitespace-pre-wrap')?.textContent).toBe(before!.description);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });
  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

const NOVEMBER_19_EVIDENCE = 'Julian confirmed employer agreed to post, Nov 19 2026';

describe.each([
  ['c8dfdd1c-4146-4755-b8ef-d7a4e857536c', '7c6c839e-2de8-4737-94e6-2cf0a2e3c039', 'Shef Spice Restaurant & Sports Bar', 'Cook', '2026-11-19T16:10:25.137364Z', "St. Johnston's Village, Antigua", "St. Johnston's Village", null, 'Food & Beverage'],
  ['0e8fa356-3fe7-436e-82ed-1643e81fd51f', '3477c23b-1e11-4e0d-b54c-74112b690ea1', 'Paperclips Antigua', 'Warehouse Attendant', '2026-11-19T16:34:18.253277Z', "Royal Palm Place, Friars Hill Road, St. John's, Antigua", "Royal Palm Place, Friars Hill Road, St. John's", 'Saint John', 'Retail & Trade'],
  ['82373c72-efa7-4201-af60-4d10e60cd85e', '3477c23b-1e11-4e0d-b54c-74112b690ea1', 'Paperclips Antigua', 'Delivery Driver', '2026-11-19T16:34:44.717645Z', "Royal Palm Place, Friars Hill Road, St. John's, Antigua", "Royal Palm Place, Friars Hill Road, St. John's", 'Saint John', 'Retail & Trade'],
  ['75e6b3e4-c64a-4caf-aee3-ada51c66eaec', '8f89c5a4-ce17-402a-8152-cde2dc9ff865', 'Tropical Adventures', 'Senior Accountant', '2026-11-19T18:44:41.599529Z', "St. John's, Antigua", "St. John's", 'Saint John', null],
] as const)('%s November 19 vacancy-scoped allowlist', (jobId, companyId, companyName, title, createdAt, companyLocation, locality, region, industry) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-19T20:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = companyLocation;
    db.job!.company.website = null;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
      contact_email?: string;
      contact_phone?: string;
    };
    company.industry = industry;
    company.contact_email = 'hidden-contact@example.com';
    company.contact_phone = '268-555-0100';
    db.job!.title = title;
    db.job!.location = null;
    db.job!.job_type = 'full_time';
    db.job!.description = `Hiring for this ${title} vacancy.`;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = createdAt;
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting for only the recorded vacancy without a deadline, pay, or contact details', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn: '2026-11-19', evidenceReference: NOVEMBER_19_EVIDENCE,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: createdAt,
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.hiringOrganization).not.toHaveProperty('logo');
    expect(schema.hiringOrganization).not.toHaveProperty('sameAs');
    expect(schema.hiringOrganization).not.toHaveProperty('description');
    expect(schema.jobLocation.address.addressCountry).toBe('AG');
    if (locality) expect(schema.jobLocation.address.addressLocality).toBe(locality);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressLocality');
    if (region) expect(schema.jobLocation.address.addressRegion).toBe(region);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressRegion');
    expect(schema.jobLocation.address).not.toHaveProperty('streetAddress');
    expect(schema.jobLocation.address).not.toHaveProperty('postalCode');
    if (industry) expect(schema.industry).toBe(industry);
    else expect(schema).not.toHaveProperty('industry');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema.datePosted).not.toBe('2026-11-19');
    const markup = JSON.stringify(schema);
    expect(markup).not.toContain('hidden-contact@example.com');
    expect(markup).not.toContain('268-555-0100');
    expect(markup).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    expect(schema.description).toBe(`<p>Hiring for this ${title} vacancy.</p>`);
    const html = await pageHtml();
    expect(html).toContain(`Hiring for this ${title} vacancy.`);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

const ABFA_EVIDENCE = 'Julian confirmed employer (ABFA General Secretary) agreed by email, Nov 19 2026';

describe('3339cbaa-e3d1-4b4c-a634-45381e48f99e November 19 ABFA vacancy-scoped allowlist', () => {
  const jobId = '3339cbaa-e3d1-4b4c-a634-45381e48f99e';
  const companyId = 'ceed78ec-be65-4a6e-b085-4e415991017a';
  const companyName = 'Antigua and Barbuda Football Association (ABFA)';
  const title = 'Assistant General Secretary';
  const createdAt = '2026-11-19T21:31:33.581388Z';
  const deadlineSentence = 'The deadline for applications is Friday, December 4, 2026 at 4:00 p.m.';

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-19T22:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = 'Paynters, St. George, Antigua';
    db.job!.company.website = null;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
    };
    company.industry = null;
    db.job!.title = title;
    db.job!.location = null;
    db.job!.job_type = 'full_time';
    db.job!.description = `ABFA is hiring an ${title}.\n\n${deadlineSentence}`;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = createdAt;
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting without validThrough while expires_at is null', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn: '2026-11-19', evidenceReference: ABFA_EVIDENCE,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: createdAt,
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.jobLocation.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Paynters, St. George',
      addressRegion: 'Saint George',
      addressCountry: 'AG',
    });
    expect(schema).not.toHaveProperty('industry');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema.description).toContain(deadlineSentence);
    expect(JSON.stringify(schema)).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const html = await pageHtml();
    expect(html).toContain(deadlineSentence);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

const NOVEMBER_21_EVIDENCE = 'Julian confirmed employer agreed to post, Nov 21 2026';

describe.each([
  ['2f533bba-0f7a-49e1-9d42-3d1cd2c3f37d', '7850cec0-3fd7-4986-9fc4-bcf21e3dcaaf', 'Waterscaping Services', 'Pool Service Technician', '2026-11-19T22:27:15.725063Z', 'full_time', true, 'Antigua', null, null, null],
  ['dfbbf8f7-0146-48bb-9fcd-4afefe16bfb6', '77d657a4-ac5a-4eca-a49b-d746fecbfbb0', 'GGP Cleaning Service', 'Part Time Cleaners', '2026-11-20T15:20:12.859024Z', 'part_time', false, 'Antigua', null, null, 'Cleaning & Maintenance'],
  ['f26fd928-ebcf-47e1-8304-da48cbc9621d', 'ecca22b4-0a7b-40d9-ac25-7eb453dd3617', 'Treehouse Beach Club', 'Head Chef', '2026-11-20T21:54:58.350016Z', 'full_time', true, "Fort James Beach, St. John's, Antigua", "Fort James Beach, St. John's", 'Saint John', 'Tourism & Hospitality'],
  ['0b18e456-f92f-4747-a9cc-2fbf4133f837', 'ecca22b4-0a7b-40d9-ac25-7eb453dd3617', 'Treehouse Beach Club', 'Line Cook', '2026-11-20T21:55:25.950085Z', 'full_time', true, "Fort James Beach, St. John's, Antigua", "Fort James Beach, St. John's", 'Saint John', 'Tourism & Hospitality'],
  ['215d5f56-00bb-42d7-8a1b-fec54d343ea6', 'ecca22b4-0a7b-40d9-ac25-7eb453dd3617', 'Treehouse Beach Club', 'Beach Waiter', '2026-11-20T21:55:40.343406Z', 'full_time', true, "Fort James Beach, St. John's, Antigua", "Fort James Beach, St. John's", 'Saint John', 'Tourism & Hospitality'],
  ['1ae4c066-16b5-46b2-a43b-3fb4710f7801', 'ecca22b4-0a7b-40d9-ac25-7eb453dd3617', 'Treehouse Beach Club', 'Steward (Kitchen Assistant)', '2026-11-20T21:56:11.363485Z', 'full_time', false, "Fort James Beach, St. John's, Antigua", "Fort James Beach, St. John's", 'Saint John', 'Tourism & Hospitality'],
] as const)('%s November 21 vacancy-scoped allowlist', (jobId, companyId, companyName, title, createdAt, jobType, unconfirmed, companyLocation, locality, region, industry) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-21T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = companyLocation;
    db.job!.company.website = null;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
    };
    company.industry = industry;
    db.job!.title = title;
    db.job!.location = null;
    db.job!.job_type = jobType;
    db.job!.description = `Hiring for this ${title} vacancy.`;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = createdAt;
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting for only the recorded vacancy without a deadline, pay, or contact details', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn: '2026-11-21', evidenceReference: NOVEMBER_21_EVIDENCE,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(unconfirmed ? true : undefined);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: createdAt,
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.jobLocation.address.addressCountry).toBe('AG');
    if (locality) expect(schema.jobLocation.address.addressLocality).toBe(locality);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressLocality');
    if (region) expect(schema.jobLocation.address.addressRegion).toBe(region);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressRegion');
    expect(schema.jobLocation.address).not.toHaveProperty('streetAddress');
    expect(schema.jobLocation.address).not.toHaveProperty('postalCode');
    if (industry) expect(schema.industry).toBe(industry);
    else expect(schema).not.toHaveProperty('industry');
    if (!unconfirmed) expect(schema.employmentType).toBe(jobType === 'part_time' ? 'PART_TIME' : 'FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema.datePosted).not.toBe('2026-11-21');
    expect(JSON.stringify(schema)).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const html = await pageHtml();
    expect(html).toContain(`Hiring for this ${title} vacancy.`);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

const NOVEMBER_12_ALLOWLIST_PR = 'https://github.com/jujulaville8-droid/JobLink/pull/131';

describe.each([
  ['71dcc48c-5fd4-40de-a604-e6b83ba11ad9', '0a924e3c-b468-4418-83fe-b23a5c86e7fd', 'Deep Blue Antigua', 'Waiter / Bartender', '2026-11-12', '2026-11-12T14:38:12.823809Z', 'Deep Blue Antigua is hiring a Waiter / Bartender on a full-time basis in English Harbour, Antigua.', 'English Harbour, Antigua', 'English Harbour', 'Saint Paul'],
  ['a8cb7222-575a-458d-aa03-286efb1494e7', 'b403485a-07d3-40e8-aa66-f9aecaa5636b', 'Private Employer — Chef', 'Chef', '2026-11-12', '2026-11-12T14:17:23.790696Z', 'A private employer is hiring a Chef on a full-time basis in Antigua.', 'Antigua', null, null],
] as const)('%s November 12 vacancy-scoped allowlist', (jobId, companyId, companyName, title, attestedOn, createdAt, description, companyLocation, locality, region) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-12T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = companyLocation;
    db.job!.company.website = null;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
      contact_email?: string;
      legal_name?: string;
    };
    company.industry = 'Food & Beverage';
    company.contact_email = 'hidden-contact@example.com';
    company.legal_name = 'Hidden Legal Name Ltd';
    db.job!.title = title;
    db.job!.location = null;
    db.job!.job_type = 'full_time';
    db.job!.description = description;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
    db.job!.expires_at = null;
    db.job!.created_at = createdAt;
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting for only the recorded vacancy with the stated full-time type and no deadline or pay', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn, evidenceReference: NOVEMBER_12_ALLOWLIST_PR,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: createdAt,
      employmentType: 'FULL_TIME',
      industry: 'Food & Beverage',
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.hiringOrganization).toEqual({ '@type': 'Organization', name: companyName });
    expect(schema.jobLocation.address.addressCountry).toBe('AG');
    if (locality) expect(schema.jobLocation.address.addressLocality).toBe(locality);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressLocality');
    if (region) expect(schema.jobLocation.address.addressRegion).toBe(region);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressRegion');
    expect(schema.jobLocation.address).not.toHaveProperty('streetAddress');
    expect(schema.jobLocation.address).not.toHaveProperty('postalCode');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema.datePosted).not.toBe(attestedOn);
    const markup = JSON.stringify(schema);
    expect(markup).not.toContain('hidden-contact@example.com');
    expect(markup).not.toContain('Hidden Legal Name');
    expect(schema.description).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    expect(schema.description).toBe(`<p>${description}</p>`);
    const html = await pageHtml();
    expect(html).toContain(description);
    expect(html).toContain('Sign In to Apply');
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

const NOVEMBER_13_ALLOWLIST_PR = 'https://github.com/jujulaville8-droid/JobLink/pull/138';
const MOUNT_JOY_DESCRIPTION = 'Mount Joy Service Centre is hiring a Pump Attendant / Cashier in Mount Joy, Antigua.\n\nApply on this JobLink Antigua page. Applications are forwarded straight to Mount Joy Service Centre.';
const CLINICAL_DESCRIPTION = 'Position: Clinical Medical Assistant\n\nPosition Summary\nTo provide clinical, administrative, and patient care support to the medical team, ensuring efficient clinic operations and a positive patient experience.\n\nApply on this JobLink Antigua page. Applications are forwarded straight to the employer.';

describe('45b8e81c-d9b2-4604-867f-cd10835cf3a3 November 13 confidential allowlist', () => {
  const jobId = '45b8e81c-d9b2-4604-867f-cd10835cf3a3';
  const companyId = 'b2c41f29-5d70-4d4e-b978-38e46f20cbce';
  const sentinelName = 'Sentinel Hidden Employer';
  const sentinelEmail = 'hidden-contact@example.com';
  const sentinelPhone = '+1-268-555-0199';
  const sentinelLogo = 'https://example.com/hidden-logo.png';
  const sentinelSite = 'https://hidden-employer.example';

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-14T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = sentinelName;
    db.job!.company.location = "St. John's, Antigua";
    db.job!.company.website = sentinelSite;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry' | 'logo_url' | 'description'> & {
      industry: string | null;
      logo_url: string | null;
      description: string | null;
      contact_email?: string;
      contact_phone?: string;
      legal_name?: string;
    };
    company.logo_url = sentinelLogo;
    company.description = 'Hidden company profile.';
    company.industry = 'Healthcare';
    company.contact_email = sentinelEmail;
    company.contact_phone = sentinelPhone;
    company.legal_name = 'Hidden Legal Name Ltd';
    db.job!.title = 'Clinical Medical Assistant';
    db.job!.location = "St. John's, Antigua" as unknown as null;
    db.job!.job_type = 'full_time';
    db.job!.description = CLINICAL_DESCRIPTION;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-14T00:28:45.945975Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = true;
  });

  it('records the vacancy without emitting JobPosting or the hidden employer', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId,
      companyName: 'Confidential employer',
      attestedOn: '2026-11-13',
      evidenceReference: NOVEMBER_13_ALLOWLIST_PR,
      employmentTypeUnconfirmed: true,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const data = await schemas();
    expect(data.map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
    const markup = JSON.stringify(data);
    expect(markup).not.toContain('hiringOrganization');
    expect(markup).not.toContain(sentinelName);
    expect(markup).not.toContain(sentinelEmail);
    expect(markup).not.toContain(sentinelPhone);
    expect(markup).not.toContain(sentinelLogo);
    expect(markup).not.toContain(sentinelSite);
    expect(markup).not.toContain('Hidden Legal Name');
    expect(markup).not.toContain('Healthcare');
    const html = await pageHtml();
    expect(html).toContain('Confidential employer');
    expect(html).toContain('Clinical Medical Assistant');
    expect(html).toContain('St. John&#x27;s, Antigua');
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain(sentinelName);
    expect(html).not.toContain(sentinelEmail);
    expect(html).not.toContain(sentinelPhone);
    expect(html).not.toContain(sentinelLogo);
    expect(html).not.toContain(sentinelSite);
    expect(html).not.toContain('tel:');
    const metadata = await generateMetadata({ params: Promise.resolve({ id: jobId }) });
    expect(JSON.stringify(metadata)).not.toContain(sentinelName);
    expect(JSON.stringify(metadata)).not.toContain(sentinelEmail);
    expect(metadata.title).toEqual({ absolute: 'Clinical Medical Assistant at Confidential employer | JobLink' });
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('stays on the public page without JobPosting because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
    expect(await pageHtml()).toContain('Sign In to Apply');
  });
});

describe('98ab1673-6109-4e0f-af98-e3ce3a75482b November 13 Mount Joy allowlist', () => {
  const jobId = '98ab1673-6109-4e0f-af98-e3ce3a75482b';
  const companyId = 'aa6580a8-1628-4e0e-a634-26b4736e68fd';
  const companyName = 'Mount Joy Service Centre';
  const sentinelEmail = 'hidden-contact@example.com';
  const sentinelPhone = '+1-268-555-0199';

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-11-14T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = 'Mount Joy, Antigua';
    db.job!.company.website = null;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
      contact_email?: string;
      contact_phone?: string;
      legal_name?: string;
    };
    company.industry = 'Gas station / service centre';
    company.contact_email = sentinelEmail;
    company.contact_phone = sentinelPhone;
    company.legal_name = 'Hidden Legal Name Ltd';
    db.job!.title = 'Pump Attendant / Cashier';
    db.job!.location = 'Mount Joy, Antigua' as unknown as null;
    db.job!.job_type = 'full_time';
    db.job!.description = MOUNT_JOY_DESCRIPTION;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-14T00:28:45.945975Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
  });

  it('emits JobPosting with the public organization name, the stored full-time type, and no contact, pay, or deadline', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId,
      companyName,
      attestedOn: '2026-11-13',
      evidenceReference: NOVEMBER_13_ALLOWLIST_PR,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(true);
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title: 'Pump Attendant / Cashier',
      directApply: false,
      datePosted: '2026-11-14T00:28:45.945975Z',
      industry: 'Gas station / service centre',
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.hiringOrganization).toEqual({ '@type': 'Organization', name: companyName });
    expect(schema.jobLocation.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Mount Joy',
      addressCountry: 'AG',
    });
    expect(schema.employmentType).toBe('FULL_TIME');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema).not.toHaveProperty('telephone');
    expect(schema).not.toHaveProperty('email');
    expect(schema.datePosted).not.toBe('2026-11-13');
    const markup = JSON.stringify(schema);
    expect(markup).not.toContain(sentinelEmail);
    expect(markup).not.toContain(sentinelPhone);
    expect(markup).not.toContain('Hidden Legal Name');
    expect(markup).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    expect(schema.description).not.toMatch(/\+?\d[\d\s().-]{6,}\d/);
    expect(schema.description).toBe('<p>Mount Joy Service Centre is hiring a Pump Attendant / Cashier in Mount Joy, Antigua.</p><p>Apply on this JobLink Antigua page. Applications are forwarded straight to Mount Joy Service Centre.</p>');
    const html = await pageHtml();
    expect(html).toContain(MOUNT_JOY_DESCRIPTION);
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain(sentinelEmail);
    expect(html).not.toContain(sentinelPhone);
    expect(db.job).toEqual(before);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
  });
});

const DECEMBER_1_EVIDENCE = 'Julian confirmed employer agreed to post, Dec 1 2026';
const ABEC_DESCRIPTION = 'The Antigua and Barbuda Electoral Commission (ABEC) is hiring Registration Clerks for the Barbuda Registration Unit and the St. Philip South Registration Unit. This is a full-time role.\n\nApply through this JobLink Antigua job page by December 31, 2026.';

describe.each([
  ['bf33533d-1961-4abc-8667-eb17c20f4726', '3c1d9c46-cde3-49cd-822f-8699fcc5139b', 'Pir8 Beach Antigua', 'Sales Representative', '2026-11-27T15:17:16.327818Z', true, "Seafort Beach, St. Mary's, Antigua", "Seafort Beach, St. Mary's", 'Saint Mary', 'Tourism & Hospitality', null, 'Hiring for this Sales Representative vacancy.'],
  ['bdbfb39b-b11c-431c-9ef6-4b0639cadcc7', '2217d166-e747-47c2-8e90-161ab15be099', "Cloggy's Café", 'Bartender / Waiter', '2026-11-27T19:03:52.334635Z', true, 'Catamaran Marina, Falmouth Harbour, Antigua', 'Catamaran Marina, Falmouth Harbour', 'Saint Paul', 'Food & Beverage', null, 'Hiring for this Bartender / Waiter vacancy.'],
  ['9eda6a98-daeb-4617-b865-c5fc95bcf81a', '235d28fa-b382-4fde-aca8-50bea9d51237', 'Cocobay Resort', 'Maintenance Coordinator', '2026-11-28T01:08:36.34168Z', false, 'Valley Church, Antigua', 'Valley Church', null, 'Tourism & Hospitality', 'https://cocobayresort.com/', 'Hiring for this Maintenance Coordinator vacancy.'],
  ['cd82e26b-86be-44f1-a270-ab3237fd1ab2', '338f75d4-5f96-4a4d-a1be-89cf621a8050', 'Antigua and Barbuda Electoral Commission (ABEC)', 'Registration Clerk', '2026-11-30T20:33:54.249101Z', false, 'Antigua and Barbuda', null, null, 'Government & Civil Service', null, ABEC_DESCRIPTION],
  ['d31cdcd4-280d-4101-a03a-36b2a4d52725', '45a508bc-9c56-488a-98f0-0a00c988c301', 'Sharefold Media', 'Administrative Assistant', '2026-11-25T22:32:14.545526Z', false, "St. John's, Antigua", "St. John's", 'Saint John', 'Marketing & Media', 'https://www.sharefoldmedia.com/', 'Hiring for this Administrative Assistant vacancy.'],
] as const)('%s December 1 vacancy-scoped allowlist', (jobId, companyId, companyName, title, createdAt, unconfirmed, companyLocation, locality, region, industry, website, description) => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-12-01T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = companyName;
    db.job!.company.location = companyLocation;
    db.job!.company.website = website;
    db.job!.company.logo_url = null;
    db.job!.company.description = null;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry'> & {
      industry: string | null;
      contact_email?: string;
      contact_phone?: string;
    };
    company.industry = industry;
    company.contact_email = 'hidden-contact@example.com';
    company.contact_phone = '268-555-0100';
    db.job!.title = title;
    db.job!.location = null;
    db.job!.job_type = 'full_time';
    db.job!.description = description;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = false;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = createdAt;
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
  });

  it('emits JobPosting for only the recorded vacancy without a deadline, pay, or contact details', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId, companyName, attestedOn: '2026-12-01', evidenceReference: DECEMBER_1_EVIDENCE,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    expect(EMPLOYER_APPROVED_JOBS[jobId].employmentTypeUnconfirmed).toBe(unconfirmed ? true : undefined);
    const schema = (await schemas())[0];
    expect(schema).toMatchObject({
      '@type': 'JobPosting',
      identifier: { value: jobId },
      title,
      directApply: false,
      datePosted: createdAt,
      employmentType: 'FULL_TIME',
      hiringOrganization: { '@type': 'Organization', name: companyName },
    });
    expect(schema.jobLocation.address.addressCountry).toBe('AG');
    if (locality) expect(schema.jobLocation.address.addressLocality).toBe(locality);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressLocality');
    if (region) expect(schema.jobLocation.address.addressRegion).toBe(region);
    else expect(schema.jobLocation.address).not.toHaveProperty('addressRegion');
    expect(schema.jobLocation.address).not.toHaveProperty('streetAddress');
    expect(schema.jobLocation.address).not.toHaveProperty('postalCode');
    if (industry) expect(schema.industry).toBe(industry);
    else expect(schema).not.toHaveProperty('industry');
    if (website) expect(schema.hiringOrganization.sameAs).toBe(website);
    else expect(schema.hiringOrganization).not.toHaveProperty('sameAs');
    expect(schema).not.toHaveProperty('jobLocationType');
    expect(schema).not.toHaveProperty('applicantLocationRequirements');
    expect(schema).not.toHaveProperty('validThrough');
    expect(schema).not.toHaveProperty('baseSalary');
    expect(schema).not.toHaveProperty('jobBenefits');
    expect(schema.datePosted).not.toBe('2026-12-01');
    const markup = JSON.stringify(schema);
    expect(markup).not.toContain('hidden-contact@example.com');
    expect(markup).not.toContain('268-555-0100');
    expect(markup).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    for (const paragraph of description.split(/\n\s*\n/)) {
      expect(schema.description).toContain(paragraph.trim());
    }
    const html = await pageHtml();
    expect(html).toContain(title);
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain('hidden-contact@example.com');
    expect(db.job).toEqual(before);
  });

  it('emits validThrough only when expires_at is stored', async () => {
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    expect((await schemas())[0]).not.toHaveProperty('validThrough');
    db.job!.expires_at = '2026-12-20T12:00:00Z';
    expect((await schemas())[0].validThrough).toBe('2026-12-20T12:00:00.000Z');
    expect((await schemas())[0].employmentType).toBe('FULL_TIME');
    expect((await schemas())[0]).not.toHaveProperty('baseSalary');
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('stays live well into the future because no closure or deadline is recorded', async () => {
    vi.setSystemTime(new Date('2027-03-01T14:00:00Z'));
    expect((await schemas()).map(schema => schema['@type'])).toContain('JobPosting');
    expect((await schemas())[0]).not.toHaveProperty('validThrough');
  });
});

describe('d09b1035-238f-4bf6-b7d1-11076d250317 December 1 confidential Office Assistant allowlist', () => {
  const jobId = 'd09b1035-238f-4bf6-b7d1-11076d250317';
  const companyId = '72f7a8ad-9850-45db-aa34-71e853d833a8';
  const sentinelName = 'Sentinel Hidden Employer';
  const sentinelEmail = 'hidden-contact@example.com';
  const sentinelPhone = '+1-268-555-0199';
  const sentinelLogo = 'https://example.com/hidden-logo.png';
  const sentinelSite = 'https://hidden-employer.example';
  const description = 'We are hiring an Office Assistant to join our team in Antigua.\n\nResponsibilities:\n- Greeting and assisting visitors, welcoming clients and guests and helping them with what they need\n- Supporting the team, helping managers and other staff with day-to-day admin tasks to keep the office running smoothly\n\nRequirements:\n- Valid driver\'s license\n\nSalary will be discussed at interview. Apply through JobLink Antigua.';

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-12-01T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = sentinelName;
    db.job!.company.location = 'Sentinel Cove';
    db.job!.company.website = sentinelSite;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry' | 'logo_url' | 'description'> & {
      industry: string | null;
      logo_url: string | null;
      description: string | null;
      contact_email?: string;
      contact_phone?: string;
      legal_name?: string;
    };
    company.logo_url = sentinelLogo;
    company.description = 'Hidden company profile.';
    company.industry = 'Hidden Industry';
    company.contact_email = sentinelEmail;
    company.contact_phone = sentinelPhone;
    company.legal_name = 'Hidden Legal Name Ltd';
    db.job!.title = 'Office Assistant';
    db.job!.location = null;
    db.job!.job_type = 'full_time';
    db.job!.description = description;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-28T17:24:41.954874Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = true;
  });

  it('records the vacancy without emitting JobPosting, a location, or the hidden employer', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId,
      companyName: 'Confidential employer',
      attestedOn: '2026-12-01',
      evidenceReference: DECEMBER_1_EVIDENCE,
      employmentTypeUnconfirmed: true,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const data = await schemas();
    expect(data.map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
    const markup = JSON.stringify(data);
    expect(markup).not.toContain('JobPosting');
    expect(markup).not.toContain('hiringOrganization');
    expect(markup).not.toContain('addressCountry');
    expect(markup).not.toContain('addressLocality');
    expect(markup).not.toContain(sentinelName);
    expect(markup).not.toContain(sentinelEmail);
    expect(markup).not.toContain(sentinelPhone);
    expect(markup).not.toContain(sentinelLogo);
    expect(markup).not.toContain(sentinelSite);
    expect(markup).not.toContain('Sentinel Cove');
    expect(markup).not.toContain('Hidden Legal Name');
    expect(markup).not.toContain('Hidden Industry');
    expect(markup).not.toContain('baseSalary');
    const html = await pageHtml();
    expect(html).toContain('Confidential employer');
    expect(html).toContain('Office Assistant');
    expect(html).toContain('Location not provided');
    expect(html).toContain('Salary will be discussed at interview.');
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain(sentinelName);
    expect(html).not.toContain(sentinelEmail);
    expect(html).not.toContain(sentinelPhone);
    expect(html).not.toContain(sentinelLogo);
    expect(html).not.toContain(sentinelSite);
    expect(html).not.toContain('Sentinel Cove');
    expect(html).not.toContain('tel:');
    const metadata = await generateMetadata({ params: Promise.resolve({ id: jobId }) });
    expect(JSON.stringify(metadata)).not.toContain(sentinelName);
    expect(JSON.stringify(metadata)).not.toContain(sentinelEmail);
    expect(metadata.title).toEqual({ absolute: 'Office Assistant at Confidential employer | JobLink' });
    expect(db.job).toEqual(before);
  });

  it('does not turn a stored expires_at into an approval deadline or a JobPosting', async () => {
    db.job!.expires_at = '2026-12-20T12:00:00Z';
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});

describe('09a56901-05d5-4047-87c0-9d0545a15ba1 December 1 confidential Driver allowlist', () => {
  const jobId = '09a56901-05d5-4047-87c0-9d0545a15ba1';
  const companyId = 'cc0205c4-cffa-4141-8e50-97e83955684e';
  const sentinelName = 'Sentinel Hidden Employer';
  const sentinelEmail = 'hidden-contact@example.com';
  const sentinelPhone = '+1-268-555-0199';
  const sentinelLogo = 'https://example.com/hidden-logo.png';
  const sentinelSite = 'https://hidden-employer.example';
  const description = 'A private employer in Antigua is hiring a Driver. The role is available as part time or full time.\n\nIf you are a reliable driver looking for work, apply through JobLink Antigua and your application will be sent straight to the employer.\n\nApplication deadline: December 15, 2026.';

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-12-01T16:00:00Z'));
    db.job!.id = jobId;
    db.job!.company_id = companyId;
    db.job!.company.id = companyId;
    db.job!.company.company_name = sentinelName;
    db.job!.company.location = 'Sentinel Cove';
    db.job!.company.website = sentinelSite;
    const company = db.job!.company as Omit<NonNullable<typeof db.job>['company'], 'industry' | 'logo_url' | 'description'> & {
      industry: string | null;
      logo_url: string | null;
      description: string | null;
      contact_email?: string;
      contact_phone?: string;
      legal_name?: string;
    };
    company.logo_url = sentinelLogo;
    company.description = 'Hidden company profile.';
    company.industry = 'Hidden Industry';
    company.contact_email = sentinelEmail;
    company.contact_phone = sentinelPhone;
    company.legal_name = 'Hidden Legal Name Ltd';
    db.job!.title = 'Driver';
    db.job!.location = 'Antigua' as unknown as null;
    db.job!.job_type = 'full_time';
    db.job!.description = description;
    db.job!.status = 'active';
    db.job!.expires_at = null;
    db.job!.created_at = '2026-11-30T15:38:53.883501Z';
    db.job!.salary_min = null;
    db.job!.salary_max = null;
    db.job!.salary_visible = true;
    db.job!.posted_by_admin = true;
    const listing = db.job as NonNullable<typeof db.job> & { benefits?: string[]; is_confidential?: boolean };
    listing.benefits = [];
    listing.is_confidential = true;
  });

  it('records the vacancy without emitting JobPosting, a deadline, or the hidden employer', async () => {
    const before = structuredClone(db.job);
    expect(EMPLOYER_APPROVED_COMPANIES).not.toHaveProperty(companyId);
    expect(getEmployerApproval(companyId, jobId)).toMatchObject({
      companyId,
      companyName: 'Confidential employer',
      attestedOn: '2026-12-01',
      evidenceReference: DECEMBER_1_EVIDENCE,
      employmentTypeUnconfirmed: true,
    });
    expect(EMPLOYER_APPROVED_JOBS[jobId].validThrough).toBeUndefined();
    const data = await schemas();
    expect(data.map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
    const markup = JSON.stringify(data);
    expect(markup).not.toContain('JobPosting');
    expect(markup).not.toContain('hiringOrganization');
    expect(markup).not.toContain('validThrough');
    expect(markup).not.toContain('December 15, 2026');
    expect(markup).not.toContain(sentinelName);
    expect(markup).not.toContain(sentinelEmail);
    expect(markup).not.toContain(sentinelPhone);
    expect(markup).not.toContain(sentinelLogo);
    expect(markup).not.toContain(sentinelSite);
    expect(markup).not.toContain('Sentinel Cove');
    const html = await pageHtml();
    expect(html).toContain('Confidential employer');
    expect(html).toContain('Driver');
    expect(html).toContain('Antigua');
    expect(html).not.toContain('Location not provided');
    expect(html).not.toContain('Application deadline: December 15, 2026.');
    expect(html).toContain('Sign In to Apply');
    expect(html).not.toContain(sentinelName);
    expect(html).not.toContain(sentinelEmail);
    expect(html).not.toContain(sentinelPhone);
    expect(html).not.toContain('Sentinel Cove');
    expect(db.job!.description).toContain('Application deadline: December 15, 2026.');
    const metadata = await generateMetadata({ params: Promise.resolve({ id: jobId }) });
    expect(JSON.stringify(metadata)).not.toContain(sentinelName);
    expect(JSON.stringify(metadata)).not.toContain(sentinelEmail);
    expect(JSON.stringify(metadata)).not.toContain('December 15, 2026');
    expect(metadata.title).toEqual({ absolute: 'Driver at Confidential employer | JobLink' });
    expect(db.job).toEqual(before);
  });

  it('does not allowlist the closed duplicate driver', () => {
    expect(EMPLOYER_APPROVED_JOBS).not.toHaveProperty('f6d2745c-a2d1-496b-9ff1-be981dad3f8a');
  });

  it('excludes other vacancies at the same company', async () => {
    db.job!.id = 'synthetic-other-vacancy';
    expect(getEmployerApproval(companyId, db.job!.id)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });

  it('does not carry permission to a different company', async () => {
    db.job!.company_id = 'synthetic-other-company';
    db.job!.company.id = db.job!.company_id;
    expect(getEmployerApproval(db.job!.company_id, jobId)).toBeNull();
    expect((await schemas()).map(schema => schema['@type'])).toEqual(['BreadcrumbList']);
  });
});
