export const metadata = {
  title: 'Privacy Policy',
  description: 'JobLink privacy policy. How we collect, use, and protect your data.',
  alternates: { canonical: 'https://joblinkantigua.com/privacy' },
  openGraph: {
    title: 'Privacy Policy | JobLink',
    description: 'JobLink privacy policy. How we collect, use, and protect your data.',
    url: 'https://joblinkantigua.com/privacy',
    siteName: 'JobLink',
  },
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white py-16 px-4">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl md:text-4xl font-bold font-display text-primary mb-2">
          Privacy Policy
        </h1>
        <p className="text-text-light mb-10">Last updated: December 2, 2026</p>

        <div className="prose prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              1. Information We Collect
            </h2>
            <p className="text-text-light leading-relaxed">
              When you create an account on JobLink, we collect your email
              address and the information you provide in your profile, including
              your name, phone number, location, skills, work experience,
              education, and uploaded documents such as your CV and cover
              letters. Employers provide company information including company
              name, description, industry, and logo.
            </p>
            <p className="mt-3 text-text-light leading-relaxed">
              If you request hiring help without an account, we collect your
              business name, contact name, email, optional phone number and the
              vacancy details you submit. We use these to respond to your request
              and coordinate the service. These contact details and our follow-up
              notes are available to authorised JobLink administrators, not
              published as part of the request. We agree any public vacancy
              details with you before publishing. Requesting help does not
              subscribe you to marketing emails. Contact us to correct or request
              removal of your enquiry.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              2. How We Use Your Information
            </h2>
            <ul className="list-disc pl-5 text-text-light space-y-2">
              <li>To create and manage your account</li>
              <li>To display your profile to employers when you apply for jobs</li>
              <li>To match you with relevant job opportunities</li>
              <li>To send you email notifications about applications, job alerts, and platform updates</li>
              <li>To enable employers to review applicants for their job listings</li>
              <li>To improve and maintain the platform</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              3. Profile Visibility
            </h2>
            <p className="text-text-light leading-relaxed">
              Job seekers have full control over their profile visibility. You
              can choose to be &quot;Actively Looking&quot; (visible to all
              employers), &quot;Open to Opportunities&quot; (visible only when
              you apply), or &quot;Not Looking&quot; (completely hidden from
              employer searches). When you apply to a job, the employer for that
              specific listing can see your profile regardless of your
              visibility setting.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              4. Data Storage and Security
            </h2>
            <p className="text-text-light leading-relaxed">
              Your data is stored securely using Supabase, a managed database
              platform with encryption at rest and in transit. Uploaded files
              (CVs, cover letters, logos) are stored in secure cloud storage.
              We implement row-level security policies to ensure users can only
              access data they are authorized to view.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              5. Data Sharing
            </h2>
            <p className="text-text-light leading-relaxed">
              We do not sell your personal data to third parties. Your profile
              information is shared with employers only in accordance with your
              visibility settings and when you apply to their job listings. We
              may share anonymized, aggregate data for analytics purposes.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              6. Cookies
            </h2>
            <p className="text-text-light leading-relaxed">
              We use essential cookies to maintain your login session and
              remember your preferences. We do not use third-party tracking
              cookies or advertising cookies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              7. JobLink Mobile App
            </h2>
            <p className="text-text-light leading-relaxed mb-3">
              The JobLink app for iPhone and Android uses the same account and
              the same data as this website. In addition, the app:
            </p>
            <ul className="list-disc pl-5 text-text-light space-y-2">
              <li>
                Lets you sign in with email and password, Google, or Apple. With
                Apple, you can choose to hide your email address; we only
                receive what Apple shares.
              </li>
              <li>
                Keeps your sign-in session in your phone&apos;s secure storage
                (Keychain on iPhone, encrypted storage on Android).
              </li>
              <li>
                Asks for permission before sending notifications. If you allow
                them, we store a push token for your device so we can tell you
                about your applications and messages. You can turn notifications
                off at any time in your phone&apos;s settings.
              </li>
              <li>
                Asks for access to your photos only when you choose to set a
                profile photo, and to files only when you choose to upload a
                resume. Nothing else on your phone is read.
              </li>
              <li>
                Records the country your account was created from, based on your
                internet connection, to apply our application rules for some
                countries. It does not use your phone&apos;s GPS location.
              </li>
              <li>
                Contains no advertising, does not track you across other apps or
                websites, and does not sell your data.
              </li>
            </ul>
            <p className="text-text-light leading-relaxed mt-3">
              You can delete your account and its data from inside the app
              (Account, then Delete account) or on the website.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              8. Your Rights
            </h2>
            <ul className="list-disc pl-5 text-text-light space-y-2">
              <li>Access and download your personal data</li>
              <li>Update or correct your information at any time</li>
              <li>Delete your account and all associated data</li>
              <li>Change your profile visibility settings</li>
              <li>Opt out of non-essential email notifications</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-primary mb-3">
              9. Contact Us
            </h2>
            <p className="text-text-light leading-relaxed">
              If you have questions about this privacy policy or your data,
              contact us at{' '}
              <a
                href="mailto:hello@joblinkantigua.com"
                className="text-primary-light hover:underline"
              >
                hello@joblinkantigua.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
