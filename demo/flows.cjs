const { PrismaClient } = require('@prisma/client'),
  assert = require('assert/strict');
module.exports = async function ({ browser, login, admin, one, site, dir }) {
  const db = new PrismaClient();
  try {
    const two = await login('officer', 'teja@civicroads.com');
    const citizen = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
      permissions: ['geolocation'],
      geolocation: { latitude: 17.59697, longitude: 78.486203, accuracy: 9 },
    });
    citizen.setDefaultTimeout(12000);
    await citizen.route('**/*', (r) => (r.request().url().startsWith(site) ? r.continue() : r.abort()));
    let p;
    async function report() {
      const run = 'Academic sample ' + Date.now();
      await citizen.goto(site + '/report');
      await citizen.fill('[name=citizenName]', 'Demo Citizen');
      await citizen.locator('input[type=file]').last().setInputFiles('.cache/roads/3.jpg');
      await citizen.getByAltText('Selected pothole photo').waitFor();
      await citizen.fill('[name=latitude]', '17.59697');
      await citizen.fill('[name=longitude]', '78.486203');
      await citizen.fill('[name=description]', run);
      await citizen.fill('[name=address]', 'CMR Technical Campus - academic test');
      await citizen.check('[type=checkbox]');
      const t = Date.now();
      await citizen.click('[type=submit]');
      await citizen.getByText('Report submitted', { exact: true }).waitFor();
      const complaintCode = await citizen.getByText(/^CR-[0-9]{8}$/).innerText();
      const row = await db.complaint.findUniqueOrThrow({
        where: { complaintCode },
        include: { assignedOfficer: { select: { employeeId: true, email: true } } },
      });
      console.log(
        'report',
        Date.now() - t,
        row.routingStatus,
        row.aiStatus,
        row.potholeCount,
        row.assignedOfficer?.employeeId,
      );
      assert(row.assignedOfficer && row.aiStatus === 'COMPLETED' && row.potholeCount > 0);
      const officer = row.assignedOfficer.email === 'divya@civicroads.com' ? one : two;
      const registered = Date.now();
      const total = await db.complaint.count(),
        assigned = await db.complaint.count({ where: { assignedOfficerId: row.assignedOfficerId } });
      await Promise.all([
        officer
          .getByText('Total assigned', { exact: true })
          .locator('..')
          .getByText(String(assigned), { exact: true })
          .waitFor(),
        admin
          .getByText(/Total Complaints/i)
          .first()
          .locator('..')
          .getByText(String(total), { exact: true })
          .waitFor(),
      ]);
      console.log('Both counts match database after receipt (ms)', Date.now() - registered);
      const file = citizen.waitForEvent('download');
      await citizen.getByText('Download PDF').click();
      await (await file).saveAs('.cache/demo-receipt.pdf');
      return { ...row, officer };
    }
    async function track(c) {
      await citizen.goto(site + '/track');
      await citizen.fill('[name=complaintCode]', c.complaintCode);
      await citizen.click('[type=submit]');
      await citizen.getByText(c.complaintCode, { exact: true }).first().waitFor();
    }
    async function act(name, extra = {}) {
      const form = p
        .locator('details')
        .filter({ has: p.locator('summary').filter({ hasText: name }) })
        .first();
      await form.locator('summary').click();
      if (name !== 'Upload evidence') await form.locator('[name=remarks]').fill('Private workflow remarks');
      for (const [key, value] of Object.entries(extra)) {
        const input = form.locator('[name=' + key + ']');
        if (key === 'image') await input.setInputFiles(value);
        else if (value === true) await input.check();
        else if (await input.evaluate((e) => e.tagName === 'SELECT')) await input.selectOption(value);
        else await input.fill(value);
      }
      const response = p.waitForResponse(
        (r) => r.url().includes('/api/officer/') && ['PATCH', 'POST'].includes(r.request().method()),
      );
      await form.locator('button').filter({ hasText: name }).click();
      const result = await response;
      if (!result.ok()) throw Error(name + ' ' + result.status() + ' ' + (await result.json()).message);
      await p.waitForTimeout(400);
      console.log(name, 'passed');
    }

    if (process.argv.includes('sample')) {
      await report();
      return;
    }
    let first = { officer: one };
    if (!process.argv.includes('portals')) {
      first = await report();
      const second = await report();
      assert.notEqual(first.assignedOfficerId, second.assignedOfficerId);
      const engineer = await db.officer.findFirstOrThrow({
        where: { municipalityId: first.municipalityId, role: 'FIELD_ENGINEER' },
      });
      p = first.officer;
      await track(first);
      await p.reload();
      await p.getByText('Total assigned', { exact: true }).waitFor();
      await p.screenshot({ path: '.cache/demo-overview.png' });
      await p.goto(site + '/officer/notifications');
      await p.getByText(first.complaintCode, { exact: false }).first().waitFor();
      await p.getByText('Mark all as read').click();
      await p.getByText('0 unread', { exact: true }).waitFor();
      await p.goto(site + '/officer/complaints');
      await p.getByText(first.complaintCode).click();
      await p.getByAltText('Original road report').waitFor();
      await p.getByText('Zoom in').click();
      await p.getByText('Zoom out').click();
      await p.getByText('Show original image').click();
      await p.getByText('Show detections').click();
      await act('Begin review');
      await act('Verify assessment', { status: 'CONFIRMED' });
      await act('Record inspection', {
        date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
        areaSqM: '2',
        rate: '150',
        rateSource: 'Test rate',
        charges: '20',
      });
      await p.getByText(/Measurement estimate ₹ 320/).waitFor();
      await act('Create work order', {
        assignee: 'engineerId/' + engineer.id,
        expected: '2032-05-01',
        instructions: 'Repair and inspect surface',
        publishDeadline: true,
      });
      await act('Start work');
      await act('Record progress');
      await act('Upload evidence', { image: '.cache/roads/2.jpg' });
      await act('Complete repair', {
        repairDescription: 'Surface restored after paving',
        actualCost: '340',
        publicEvidence: true,
      });
      await p.getByText('Actual expenditure ₹ 340').waitFor();

      await citizen.getByText(/Repair completed on/).waitFor();
      await citizen.getByAltText('Approved repair evidence').waitFor();
      console.log('live completion received');
      await p.screenshot({ path: '.cache/demo-complete.png', fullPage: true });
      await p.goto(site + '/officer/complaints/' + second.id);
      await p.getByText(/Complaint unavailable/).waitFor();
      p = second.officer;
      await track(second);
      await p.goto(site + '/officer/complaints/' + second.id);
      await act('Begin review');
      await act('Reject complaint', {
        rejectionReason: 'Internal duplicate',
        publicMessage: 'Already being repaired under another report.',
      });

      await citizen.getByText(/Already being repaired/).waitFor();
      assert(!/Internal duplicate|Private workflow/.test(await citizen.locator('body').innerText()));
      console.log('live rejection received');
    }
    for (const [page, role, names] of [
      [first.officer, 'officer', ['analytics', 'profile', 'reports']],
      [
        admin,
        'admin',
        [
          'municipalities',
          'officers',
          'postal',
          'boundaries',
          'complaints',
          'work-orders',
          'reassignment',
          'ai-monitoring',
          'analytics',
          'audit-logs',
          'notifications',
          'settings',
          'profile',
          'reports',
        ],
      ],
    ]) {
      for (const name of names) {
        const errors = [];
        const response = (r) => {
          if (r.url().includes('/api/') && r.status() >= 400) errors.push(r.status());
        };
        page.on('response', response);
        await page.goto(site + '/' + role + '/' + name);
        await page.waitForTimeout(520);
        console.log(role, name, errors);
        page.off('response', response);
        assert.equal(errors.length, 0);
      }
      for (const [button, ext] of [
        ['PDF', 'pdf'],
        ['Excel', 'xlsx'],
        ...(role === 'admin' ? [['CSV', 'csv']] : []),
      ]) {
        const d = page.waitForEvent('download');
        await page.getByText('Download ' + button).click();
        await (await d).saveAs('.cache/demo-' + role + '.' + ext);
      }
      await page.getByText('Sign out', { exact: true }).click();
      await page.waitForURL('**/' + role + '/login');
    }
  } finally {
    await db.$disconnect();
  }
};
