/** Made-up sample postings used by the "Try an example" buttons and the test suite. */
export const EXAMPLES = {
  scam: {
    label: "Remote data entry",
    company: "Northwind Logistics",
    title: "Remote Data Entry Clerk",
    text: `Remote Data Entry Clerk - Work From Home!!

Northwind Logistics is hiring immediately. No experience necessary, earn $45/hr from home with flexible hours. Earn up to $2,500 per week!

Duties: typing, filing, light admin work.

Selected candidates will receive a check to purchase home office equipment from our approved vendor. Interviews are conducted via Telegram - add our hiring manager @NWhiring.

To apply, send your full name, phone number, and a copy of your ID to northwind.hr.dept@gmail.com. Limited spots available, respond within 24 hours.`,
  },
  ghost: {
    label: "Senior engineer, posted 5 months ago",
    company: "Helix Analytics",
    title: "Senior Software Engineer (Future Opportunities)",
    postedDaysAgo: 150,
    text: `Senior Software Engineer

Helix Analytics is always looking for talented engineers to join our growing team. While we may not have an active opening that matches your background today, we'd love to add you to our talent community for future opportunities.

What you'll do:
• Build scalable systems
• Collaborate cross-functionally
• Drive innovation across the platform

What we're looking for:
• 5+ years of software engineering experience
• Strong communication skills
• Passion for data

Helix Analytics is an equal opportunity employer. We review applications on a rolling basis and will reach out if a matching role opens up.`,
  },
  legit: {
    label: "Full-stack engineer with pay range",
    company: "Brightline Health",
    title: "Full-Stack Engineer, Patient Scheduling",
    postedDaysAgo: 9,
    sourceUrl: "https://boards.greenhouse.io/brightlinehealth/jobs/0000000",
    text: `Full-Stack Engineer, Patient Scheduling

Brightline Health's scheduling team builds the tools 2,000 clinics use to book appointments. You'll report to the Engineering Manager for Scheduling and join four engineers and a designer.

What you'll do
• Own features end to end in our Next.js + TypeScript frontend and Go services
• Improve availability search latency (currently p95 900ms; target 300ms)
• Pair with clinic staff during quarterly site visits

What we're looking for
• 3+ years building production web applications
• Comfortable with PostgreSQL and writing SQL by hand
• Bonus: experience with HL7/FHIR

Compensation: $135,000 - $165,000 base, plus equity and full benefits.

Our interview process: a 30-minute recruiter call, a 60-minute technical conversation about a project you've built, and a half-day virtual onsite. Target start date is within 6 weeks of offer.`,
  },
} as const;

export type ExampleKey = keyof typeof EXAMPLES;
