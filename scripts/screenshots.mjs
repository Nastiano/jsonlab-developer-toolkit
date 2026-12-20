// Takes the README screenshots from the production build served by `npm run preview`.
// The text shown is the built-in example the visitor can load with one button.
import { chromium, devices } from '@playwright/test'

const URL = 'http://127.0.0.1:4186/jsonlab-developer-toolkit/'
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH })

async function shoot(context, file, fullPage) {
  const page = await context.newPage()
  await page.goto(URL)
  await page.getByRole('button', { name: 'Load example' }).click()
  await page.getByRole('button', { name: 'Format' }).click()
  await page.getByTestId('status').waitFor()
  await page.waitForTimeout(800)
  await page.screenshot({ path: file, fullPage })
  await page.close()
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light' })
await shoot(desktop, 'docs/screenshot.png', false)
const phone = await browser.newContext({ ...devices['iPhone 17'], colorScheme: 'light' })
await shoot(phone, 'docs/screenshot-phone.png', true)
await browser.close()
