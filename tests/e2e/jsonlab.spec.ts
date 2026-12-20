import { expect, test, type Page } from '@playwright/test'

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  return errors
}

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

/** Replaces the content of the Monaco editor with the given label by typing through its real input. */
async function setText(page: Page, label: string, text: string) {
  const editor = page.locator('.monaco-editor').filter({ has: page.getByRole('textbox', { name: label }) }).first()
  await editor.locator('.view-lines').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(text)
}

test('loads the example, formats it and reports a valid document with its two warnings', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'Load example' }).click()
  await expect(page.getByTestId('status')).toHaveAttribute('data-state', 'valid')
  await expect(page.getByTestId('warnings').getByRole('listitem')).not.toHaveCount(0)
  await page.getByRole('button', { name: 'Format' }).click()
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('"project"')
  await fits(page)
  expect(errors).toEqual([])
})

test('typing invalid JSON shows the error with line and column, and the status can jump to it', async ({ page }) => {
  await page.goto('./')
  // No brackets or quotes here: Monaco auto-closes those while typing, which is what a real user gets too.
  await setText(page, 'JSON text', '1 2')
  await expect(page.getByTestId('status')).toHaveAttribute('data-state', 'invalid')
  await expect(page.getByTestId('status')).toContainText('line 1, column 3')
  await page.getByTestId('status').getByRole('button').first().click()
  await expect(page.locator('.monaco-editor .cursor').first()).toBeVisible()
})

test('a JSON Schema accepts the example, then marks the exact problems in a file that breaks it', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('tab', { name: 'Validate' }).click()
  await page.getByRole('button', { name: 'Load example schema' }).click()
  await expect(page.getByTestId('validation-ok')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('validation')).toContainText('matches the schema')

  await page.getByRole('tab', { name: 'Editor' }).click()
  await page.getByTestId('file-input').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"project":1,"version":"one","maintainers":[]}'),
  })
  await page.getByRole('tab', { name: 'Validate' }).click()
  const problems = page.getByTestId('problems')
  await expect(problems).toBeVisible({ timeout: 15_000 })
  expect(await problems.getByRole('listitem').count()).toBeGreaterThanOrEqual(3)
  await expect(page.getByTestId('validation-ok')).toHaveCount(0)
})

test('the comparison finds the changes by path and ignores order and number format', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('tab', { name: 'Compare' }).click()
  await page.getByRole('button', { name: 'Load example' }).click()
  await expect(page.getByTestId('diff-summary')).toHaveText('1 added, 0 removed, 3 changed')
  await expect(page.getByTestId('changes')).toContainText('$.db.ssl')
  await expect(page.getByTestId('changes')).not.toContainText('$.port')
  await fits(page)
})

test('the tree finds a value by search and highlights its path', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Load example' }).click()
  await page.getByRole('tab', { name: 'Tree' }).click()
  await page.getByRole('searchbox').fill('JSONLab')
  await expect(page.getByTestId('tree-note')).toContainText('match')
  await expect(page.getByTestId('tree').locator('[data-path]').filter({ hasText: 'JSONLab' }).first()).toBeVisible()
  await fits(page)
})

test('the text survives a reload, and the language switch is remembered', async ({ page }) => {
  await page.goto('./')
  await setText(page, 'JSON text', '{"keep":"me"}')
  await expect(page.getByTestId('status')).toHaveAttribute('data-state', 'valid')
  await page.waitForTimeout(700)
  await page.reload()
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('keep')
  await page.getByRole('button', { name: 'ES' }).click()
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Comparar' })).toBeVisible()
})

test('dark theme applies to the page and to the editor', async ({ page }) => {
  await page.goto('./')
  const toggle = page.getByRole('button', { name: /^Theme:/ })
  for (let i = 0; i < 3 && (await page.locator('html').getAttribute('data-theme')) !== 'dark'; i++) await toggle.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.monaco-editor').first()).toHaveClass(/vs-dark/)
})

