# Roc Candy Operations and Release Guide

Status: authoritative current operations document
Last reviewed against the repository: 2026-12-21

The site is launched and in production. Use it with `docs/architecture-notes.md`. Deferred or optional work belongs only in `docs/future-improvements.md`.

## December 2026 order and checkout release

Apply `docs/sql/2026-12-21-order-invoices.sql` to the target database before
deploying the order changes. The migration is additive. It does not reconstruct
earlier payment differences. Verify the recorded previous price against the
provider for historical orders before sending a balance. Keep the columns if
rolling back code and reconcile open balance invoices before rollback.

Test an increased website order in Square sandbox. Save internally, review
the recipient and difference on the order page, then send the payment link.
Verify the signed invoice webhook receives payment and cancellation events.
Check one confirmation for the revised total after full payment and replay the
event to confirm duplicate suppression. For an uncertain send, inspect the
linked invoice in Square. Retry publication only for an existing unpaid draft.
If payment is recorded but the confirmation is pending, check the email archive
before using Save & resend confirmation. Reconcile refunds for orders with
multiple payments against their separate provider transactions.

After a failed new invoice, correct the saved order and retry invoice creation
on the first order of the group. Check the invoice and send the initial
confirmation separately if needed. Never recreate an already saved order.

Verify a test PDF includes its PO number and customer note. Confirm PayPal,
Google Pay and Apple Pay on supported devices in guest checkout. Use Ads
Manager test events and GA4 DebugView for tracking checks. Pixel debug logging
is enabled only in development.

To enable server reporting for checkout starts, generate the Conversions API
key for the configured pixel in ChatGPT Ads Manager. Store it as the server-only
`OPENAI_ADS_CONVERSIONS_API_KEY` in Vercel Production and redeploy. Without
the key, the browser pixel continues on its own. Outside `VERCEL_ENV=production`,
the server uses `validate_only`. Confirm in Ads Manager that one checkout with
a non-empty cart counts once across both sources. No purchase is needed.

## Current Production Baseline

Verified without mutating production on 2026-08-26:

- `https://roccandy.com.au` serves the storefront; `www` redirects to the apex domain.
- Checkout is live and marked `noindex`.
- `/admin` redirects to the login page for an unauthenticated browser; admin pages are marked `noindex`.
- `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and `llms.txt` respond successfully. The sitemap currently contains 36 URLs.
- Vercel preview hosts return `X-Robots-Tag: noindex, nofollow, noarchive`.
- The Apple Pay association file and Square invoice webhook health GET respond successfully.
- `/design` has a self-canonical URL, and Google site verification metadata is present.
- The active GTM container includes the expected ecommerce and enquiry event names.
- Old `/api/woo/*` URLs return 404, as intended.

Not proven by a read-only website check:

- A real Square, wallet, or PayPal payment completes end to end.
- Customer/admin email delivery reaches inboxes rather than spam.
- An authenticated admin can complete every role-specific workflow.
- Square invoice webhook delivery is configured in the Square dashboard.
- GA4, Search Console, Merchant Center, and Ads show fresh production data.

Those items require authenticated console checks or controlled transactions. They are ongoing operations, not evidence that the website is unfinished.

## Safe Change and Release Process

This process is designed so checks do not mutate production data.

1. Before editing, inspect `git status` and preserve unrelated work.
2. Make the smallest scoped change. Database, payment, auth, email, and image-processing changes require extra review.
3. Run locally:

   ```bash
   npm test
   npm run lint
   npm run build
   npm audit --omit=dev
   ```

4. Treat `npm audit` as a triage report, not an instruction to run `npm audit fix`. Review the proposed package and breaking-change risk.
5. Deploy to a Vercel preview first. Confirm the preview remains `noindex` and uses safe credentials/provider modes.
6. Perform the read-only smoke checks below. For checkout-related changes, also complete a deliberate provider sandbox or approved low-value production transaction with a reconciliation plan.
7. Promote only after the preview checks pass. Do not make dependency PRs auto-merge or auto-deploy to production.
8. Repeat production smoke checks and watch Vercel/Supabase/payment/email logs immediately after release.

### Read-only smoke checks

- Load `/`, `/design`, `/pre-made-candy`, one product page, one blog page, `/checkout`, and `/admin/login`.
- Add a product and custom design to a cart; confirm quantity/date/pricing changes update visibly. Stop before payment unless a controlled transaction was planned.
- Confirm public images, a Supabase-hosted product image, and designer preview render.
- Confirm `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and `llms.txt` respond.
- Confirm a Vercel preview response contains the noindex header.
- Confirm the browser console has no new application errors.

Do not use live checkout, refunds, admin order creation, production scheduling, or webhook replay as casual smoke tests; they create real external or business state.

## Design Studio deployment and use

Apply these additive migrations before deploying the updated admin:
`docs/sql/2026-11-07-private-design-assets.sql`,
`docs/sql/2026-11-07-order-design-catalogue-backfill.sql`, and
`docs/sql/2026-11-07-admin-order-drafts.sql`, after the base Studio migration.
They have been applied to the configured project on 2026-11-07. Original design
artwork must remain private; previews use an authenticated admin route and
exports embed server-downloaded assets. Do not change this bucket to public.

For Studio v2, apply `docs/sql/2026-11-10-candy-design-v2.sql` and then
`docs/sql/2026-11-10-studio-workflow-hardening.sql` before deploying
the application update. The first adds version 2 to the existing atomic save
function's accepted versions, preserving v1 support, revision conflict checks
and service-role-only access. It does not rewrite existing projects/orders.
The second adds the default-zero per-order complexity charge and permits private
native-resolution PNG/JPEG/WebP assets up to 20MB; the bucket remains private.
Both migrations were applied to the configured project on 2026-11-10. Verified
the default-zero column, private bucket with the three permitted MIME types and
20MB limit, and a v2 library save inside a rolled-back transaction.
A code rollback remains compatible with unchanged v1 data,
but a v1-only application cannot edit newly saved v2 documents: retain the v2
reader or roll forward after any v2 designs have been saved.

`npm run test:studio` runs the isolated Playwright integration suite on loopback
with the real library actions, asset validation, text layout and export routes;
only authentication, database/storage adapters and external effects are mocked.
It never touches real accounts, orders or email. The unit/integration suite also
exercises Studio → unsent draft → combined order → remake → resent confirmation
using real application code with mocked persistence/payment/mail boundaries.
Use the normal login flow for additional live admin verification. Never mint
sessions using application secrets. Customer proof/export buttons download
files only; they do not send mail or create orders.

The 2026-11-10 interface correction needs no additional SQL migration: visibility,
clipping and design scale are additive v2 JSON fields. Verify the supplied
left-rail/central-stage/right-settings layout, inline layer editing and direct
pixel tools as well as save/apply safeguards. For label artwork, verify hide-candy
and native cropped export. Keep existing browser recovery drafts intact during
live checks; do not restore or dismiss another admin's draft as a smoke test.
The library and recovered-work controls now open drawers from the Studio toolbar.
Check that library searching/paging leaves current artwork intact and that
closing either drawer returns focus to the workspace. These layout changes
require no database migration.

Historical import command: `npx tsx scripts/backfill-order-designs.ts` previews
the eligible count; add `--apply` to import. The 2026-11-07 run imported 208
custom designs, preserved two existing library designs, and verified that source
orders were unchanged. A second pass imported the one legacy ICO image after
adding bounded PNG extraction. No import failures remain.

For unfinished orders, use **Save draft**, then resume from the schedule's
**Draft orders** section. These drafts have not sent a confirmation or created
an invoice. Normal final submission retains the existing confirmation/invoice
workflow. Saving changes to an existing order as a draft leaves the live order
unchanged. Refresh/close has a native warning; explicitly save first.

If a draft displays **Submission in progress** after a failed request, inspect
`admin_order_drafts.published_order_ids`, timestamps and the orders table before
retrying. Only clear `publishing_at` after proving no order write occurred;
otherwise record the corresponding IDs and complete the draft. Never clear this
lock speculatively, as the write response may have been lost.

Local verification must use the normal admin login or mocked authentication in
unit tests. Do not generate signed administrator sessions from application secrets.
The earlier temporary smoke/DB helpers were removed on 2026-11-07. No helper or
test Chromium process remained at inspection; the private asset bucket was empty
before historical import. Signing-secret rotation was not performed because it
would sign out all admins; previously generated sessions were not individually
revoked. Local preview binds to `127.0.0.1`.

Apply `docs/sql/2026-11-07-candy-design-studio.sql` before deploying code that
reads the new `orders.candy_design` column. The additive migration also creates
the design library/revision tables, protected save function, and private
`candy-design-assets` bucket. It is safe to re-run and does not rewrite existing
orders. Include `public/design-fonts/` in the deployment (configured through
Next.js output tracing).

The Design tab saves reusable mockups independently of orders. Start there and
choose Create order, or open Design Studio from a create/edit order form. Saving
to the library alone never edits an order. Save & use in order returns the design
to the form; save/review the order normally to persist its snapshot. To issue an
updated customer confirmation, use Save & resend confirmation on the order.
Exports download files and do not send email automatically. To restore an old
design revision, open it from Previous revisions and save a copy.

Use a preview/sandbox order for a full save/confirmation smoke test. Check its
order preview, print specification and confirmation image match; verify internal
design notes appear only in admin/print. Do not submit a live order or send a
customer email as an incidental test. Existing orders need no migration into
advanced artwork and remain editable with their original controls.

## Dependency Maintenance

The 27 December production lockfile audit returned zero findings locally.
NextAuth 4 declares Nodemailer 7 as an optional peer for its email provider.
This site uses only the credentials provider. The scoped npm override points
that optional peer at the site's direct Nodemailer version. The mailer uses the
package's own types. Reassess the override before adding an email sign-in
provider or upgrading NextAuth. Verify clean npm ci, mocked sign-in and mail,
offline MIME rendering and preview build before release.

- Keep the lockfile committed. A deployed build does not silently upgrade because a newer package exists.
- Prioritize Internet-facing/runtime packages first: Next.js, NextAuth, and Sharp. Handle Nodemailer separately because its secure target is a major-version upgrade.
- Put each coherent update group in its own branch/PR, run tests/lint/build, inspect the lockfile, deploy a preview, and smoke-test the affected flow.
- Keep provider/package versions pinned by the lockfile until that review is complete.
- Enable Dependabot alerts/security-update PRs if desired, but require human review and passing checks. Never enable automatic merging to production.
- Review dependency alerts at least monthly and promptly when GitHub/Supabase/Vercel reports a critical issue affecting a used path.

Leaving the tree untouched avoids update-induced regressions today, but retains known denial-of-service, middleware/auth-token, image-processing, and transitive-library risk and makes a later upgrade larger. The application’s actual exposure varies: some reported Nodemailer, OAuth/email-provider, custom-server, rewrite, or low-level library APIs are not used here. Record a deliberate deferral; do not treat “the site still works” as vulnerability remediation.

## Supabase Paid Plan and Keepalive

Supabase paid-plan projects are not automatically paused for inactivity. The daily `.github/workflows/supabase-keepalive.yml` ping is therefore not needed to keep this paid project awake.

The current workflow is harmless when configured: it performs one small read through `/api/keepalive`. It can be left as a very basic health signal, removed in a dedicated housekeeping change, or replaced with real monitoring that alerts on failure. It is not independent monitoring because both the endpoint and database must work, but the workflow currently sends no purpose-built alert beyond the GitHub job failure.

Before removing it, confirm the production project is inside the paid Supabase organization—not merely that a different organization is paid. Removing the workflow does not affect application runtime, checkout, auth, database connections, backups, or performance.

Paid Supabase reduces inactivity risk but does not remove operational work:

- Keep billing/payment details current; overdue billing can still restrict service.
- Review usage and spend-cap behavior.
- Confirm automated backup availability and retention in the project dashboard; use PITR only if the business recovery objective justifies the extra cost.
- Periodically test a documented restore/export process without overwriting production.

## Payment and Order Recovery

### Website payment succeeded but no Supabase order appears

1. Do not ask the customer to pay again until the provider transaction is checked.
2. Search Square/PayPal by the transaction ID, email, amount, and time.
3. Check `payment_failures`, Vercel logs, and the orders mailbox alert for the saved checkout snapshot.
4. Reconstruct the order in admin only after verifying the exact successful charge. Record the provider/transaction ID and notes to avoid double handling.
5. If appropriate, refund from the provider/admin flow and record the reason.

### Email failed after payment/order save

- Treat the payment and Supabase order as authoritative.
- Confirm SMTP configuration/provider logs, then resend or contact the customer manually.
- Do not refund or recreate an order merely because an email failed.

### Admin Square invoice issue

- The Supabase order remains authoritative and unpaid when invoice creation fails.
- Review `square_invoice_error`, correct provider/configuration data, then use the invoice review/recovery workflow.
- For direct deposit, staff must verify the bank transfer and update the order according to the admin process; no automated bank webhook exists.

### Webhook issue

- Confirm the Square dashboard notification URL exactly matches the configured signature URL and includes `invoice.payment_made`.
- Check signature failures and provider delivery logs before replaying an event.
- The handler is idempotent enough to avoid re-emailing orders already marked paid, but replay only a known event deliberately.

## Routine Operations

Weekly or after meaningful changes:

- Review Vercel errors, payment failures, SMTP failures, and Square webhook delivery.
- Check the orders queue and overdue unpaid admin invoices.
- Review failed GitHub workflows if the keepalive/health job remains.

Monthly:

- Review dependency/security alerts and schedule controlled patches.
- Check Supabase usage, billing/spend cap, backup status, and storage growth.
- Confirm Square/PayPal/SMTP credentials are healthy and remove obsolete admin accounts.
- Check GA4/GTM, Search Console indexing, Merchant Center diagnostics, and Ads landing pages in their external consoles.
- Update the two authoritative docs when behavior changed.

Quarterly or after checkout/auth/invoice changes:

- Run one planned end-to-end transaction per active payment route, confirm the Supabase order and both emails, then refund or retain it according to the test plan.
- Test admin invoice publishing/direct deposit and the signed Square payment webhook in sandbox or with a controlled real invoice.
- Exercise role-based admin access and a non-destructive backup/export/restore rehearsal.

## Documentation and Historical Files

For future LLM work, provide only:

- `README.md`
- `docs/architecture-notes.md`
- `docs/launch-steps.md`
- the specific code/schema/migration file relevant to the requested change

The following are useful history but are not current general context: `infrastructure-map.md`, `admin-simple-map.*`, rollback references, and old pricing/schema snapshots. They may describe WooCommerce, pre-launch tasks, old test counts, old routes, or temporary file paths that are no longer valid.

When behavior changes, update the two authoritative guides in the same PR. Do not duplicate a third full architecture or launch checklist.

## Enquiry verification rollout

Release the reference-only receipt change first. Keep it as the rollback point.
Create a Managed Turnstile widget for roccandy.com.au. In the website's Vercel
Production environment set NEXT_PUBLIC_TURNSTILE_SITE_KEY to the public sitekey
and TURNSTILE_SECRET_KEY to the sensitive secret before building the protected
release. Keep both out of Preview and Development. Never expose the secret in
client code. A production deployment without either key rejects genuine enquiries.

Check the form on mobile and desktop with synthetic details and intercepted mail.
For local browser checks use a mock widget and mocked verification, with no real
SMTP credentials. Mail-disabled previews without keys skip verification and cannot
demonstrate a real challenge. During rollout check the production widget, receipt
and staff notification with a controlled inbox. Check expiry, retry, and untouched
artwork on retry. If verification blocks customers, roll back to the receipt-only
release. Removing keys alone does not restore service.

For shared throttling use a separate Vercel firewall rule limited to POST requests
to /api/enquiries. Start with logging, review traffic and metering before enforcement,
and verify checkout and quote traffic are excluded. Review aggregate outcomes
without retaining message content or verification tokens.

For enquiry monitoring, filter production runtime logs by website_enquiry.
Count staff_sent and staff_review together for accepted staff notifications.
Review the latter in the enquiries inbox and check legitimate artwork still
arrives. A withheld URL is absent from the staff message. Confirm the sender
independently if an artwork link is needed. Treat files as untrusted.

Compare receipt_sent, receipt_failed and staff_failed separately. A sent event
means SMTP submission succeeded. Use provider records to verify actual delivery.
Investigate unavailable events promptly against widget configuration and
provider health. The invalid, filtered, attachment_rejected, too_large and
rate_limited events help distinguish rejection reasons. These logs do not
configure a firewall rule or send alerts.

## Staff passkey rollout

For staging, use the protected Git branch preview for this PR. Verify its
database URL is the RocCandy staging Supabase project ybnagxceahtpvjzndbrd,
mail is disabled and it has only synthetic accounts. Apply the migration there
first. Set `ADMIN_PASSKEY_PREVIEW_ORIGIN` to the exact HTTPS branch URL and
`ADMIN_PASSKEY_MODE=enrol` as branch-scoped Preview variables, then redeploy
the preview. Use the same branch URL for both registration and sign-in.
Rehearse recovery and required mode there using synthetic records.

Leave the production mode unset until the owner approves enrolment. Back up
the intended database, verify an active named
administrator and independent operator recovery access, then apply
[the migration](sql/2026-12-27-admin-passkeys.sql) once. Confirm only the
service role has application access to the new objects. Remove unused
bootstrap settings. Check the canonical host and allow for staff to sign
in again. Deploy with `enrol` only after approval.

1. Independently verify the staff member and account. In **Settings → Users**,
   choose **Manage** for that person, open **Create passkey invitation**, and confirm your own admin
   password to generate a code. Generate a fresh code for each device. It
   replaces any unused code for the selected person. Share it directly over
   a verified separate channel. Keep it out of tickets, URLs, chat, screenshots
   and logs. If the operator cannot access the admin page, use the following
   private SQL console procedure with the verified account UUID.

```sql
insert into public.admin_passkey_invites (user_id, auth_version)
select id, auth_version from public.admin_users
where id = '<verified-user-uuid>'::uuid and is_active
on conflict (user_id) do update set auth_version = excluded.auth_version,
  code = excluded.code, expires_at = excluded.expires_at
returning code, expires_at;
```

2. On the canonical admin login page choose **Set up a passkey**.
   Enter the password and code, follow the device prompt and test a fresh
   passkey sign-in. If cancelled, issue a fresh code. Repeat for a separate
   backup such as a compatible hardware key stored safely. Two synced copies
   of one credential count once. Test both independently and check each role.
3. Use this private readiness report. Require two used keys per active account
   and an independent recovery rehearsal before requesting enforcement.

```sql
select u.id, u.role, count(k.credential_id) as registered,
       count(k.last_used_at) as tested
from public.admin_users u left join public.admin_passkeys k on k.user_id = u.id
where u.is_active group by u.id, u.role;
```

4. Only after separate approval deploy with `required`. Verify both keys,
   password-only refusal, session revocation and role access. Keep a second
   verified operator available during cutover.

For a lost device verify identity independently, identify the lost credential
using the private inventory and revoke it in a transaction. If uncertain,
disable the account and investigate before restoring access.

```sql
begin;
delete from public.admin_passkeys
where user_id = '<verified-user-uuid>'::uuid and credential_id = '<lost-key-id>';
update public.admin_users set auth_version = gen_random_uuid()
where id = '<verified-user-uuid>'::uuid;
commit;
```

Run the [device name migration](sql/2026-12-27-admin-passkey-device-names.sql)
after the original passkey migration to enable the passkey list in Admin Users.
The names are entered by an admin. Give the primary and backup recognizable
names and verify the last-used timestamp after each test sign-in.

Confirm the intended key was removed. Use the backup and a fresh invitation
to replace it. If both are lost, require independently verified owner recovery
and revoke all lost credentials before reissuing. Never reassign an account
with old keys. An emergency rollback to enrol mode restores password access
and requires owner approval. Preserve the tables and review active sessions.
