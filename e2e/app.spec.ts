import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('request', (r) => { if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) throw new Error(`Unexpected request to ${r.url()}`) })
  await page.clock.setFixedTime(new Date(2026, 11, 16, 9))
})
const day = (page: Page, name: string) => page.locator('.day', { hasText: name })

test('the sample meeting puts tasks on their days', async ({ page }) => {
  await page.goto('/?lang=vi')
  await expect(day(page, 'Thứ Năm').locator('.ticket')).toContainText('Minh')
  await expect(day(page, 'Thứ Năm').locator('.ticket')).toContainText('17:00')
  await expect(day(page, 'Thứ Sáu').locator('.ticket')).toContainText('Hùng')
  await expect(page.locator('.notes.decision')).toContainText('thêm một ca tối')
})

test('a pasted meeting is read, corrected and exported', async ({ page }) => {
  await page.goto('/?lang=vi')
  await page.getByRole('button', { name: 'Dán biên bản' }).click()
  await page.getByRole('textbox', { name: /Mỗi lượt nói/ }).fill('Vy: Nhờ anh Long gửi hợp đồng cho khách trước thứ Sáu nhé.\nLong: <img src=x onerror=document.title=1> hôm qua trời mưa.')
  await page.getByRole('button', { name: 'Đọc biên bản' }).click()
  await expect(page.locator('.task')).toHaveCount(1)
  await expect(page.getByLabel('Người làm')).toHaveValue('Long')
  await expect(page.getByLabel('Hạn', { exact: true }).last()).toHaveValue('2026-12-18')
  await expect(page.locator('.said')).toContainText('<img src=x')
  await page.getByLabel('Ngày họp').fill('2026-12-21')
  await expect(page.getByLabel('Hạn', { exact: true }).last()).toHaveValue('2026-12-25')
  await page.getByLabel('Người làm').fill('Vy')
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Tải lịch (.ics)' }).click()
  const text = readFileSync(await (await wait).path(), 'utf8')
  expect(text).toContain('DTSTART;VALUE=DATE:20261225'); expect(text).toContain('SUMMARY:Vy: ')
  await page.getByRole('button', { name: 'Không phải việc' }).click()
  await expect(page.locator('.ticket')).toHaveCount(0)
})

test('typed sentences go to the person who is speaking', async ({ page }) => {
  await page.goto('/?lang=vi')
  await page.getByRole('button', { name: 'Cuộc họp mới' }).click()
  await page.getByRole('button', { name: 'Thêm người' }).click()
  await page.getByLabel('Tên người').fill('Kiên')
  await page.getByRole('button', { name: 'Thêm', exact: true }).click()
  await page.getByPlaceholder('Gõ một câu vừa nói').fill('Em sẽ soạn biên bản nghiệm thu trong ngày mai.')
  await page.getByRole('button', { name: 'Ghi lại' }).click()
  await expect(day(page, 'Thứ Năm').locator('.ticket')).toContainText('Kiên')
})

/** The speech service itself cannot run in a test, so the browser's recogniser is replaced by one that speaks on command. */
test('spoken sentences become tasks, and listening goes on after a pause', async ({ page }) => {
  await page.addInitScript(() => {
    class Fake { onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; starts = 0
      start() { this.starts++; (window as unknown as { fake: Fake }).fake = this }
      stop() { this.onend?.() } }
    Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake })
  })
  await page.goto('/?lang=vi')
  await page.getByRole('button', { name: 'Cuộc họp mới' }).click()
  await page.getByRole('button', { name: 'Nghe cuộc họp' }).click()
  const say = (text: string, isFinal: boolean) => page.evaluate(([t, f]) => (window as unknown as { fake: { onresult: (e: unknown) => void } }).fake.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: f })] }), [text, isFinal] as const)
  await say('em sẽ gửi', false)
  await expect(page.locator('.interim')).toHaveText('em sẽ gửi')
  await say('em sẽ gửi báo giá cho khách trước thứ Sáu', true)
  await expect(day(page, 'Thứ Sáu').locator('.ticket')).toContainText('Gửi báo giá cho khách')
  expect(await page.evaluate(() => { const f = (window as unknown as { fake: { onend: () => void; starts: number } }).fake; f.onend(); return f.starts })).toBe(2)
  await page.getByRole('button', { name: 'Dừng nghe' }).click()
  await expect(page.getByRole('button', { name: 'Nghe cuộc họp' })).toBeVisible()
})

test('fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?lang=en')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
