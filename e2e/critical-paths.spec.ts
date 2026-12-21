import { expect, test, type Page } from '@playwright/test'

async function waitForWorkspace(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: /主导航|Main/i })).toBeVisible()
  await expect(page.getByText(/Pedrocchi/i).first()).toBeVisible({ timeout: 20_000 })
}

test.describe('Phase 6 critical paths', () => {
  test('boots workspace, navigates shell, and skips to main content', async ({ page }) => {
    await waitForWorkspace(page)

    const skip = page.locator('a[href="#main-content"]')
    await expect(skip).toHaveCount(1)
    await skip.evaluate((el: HTMLAnchorElement) => {
      el.focus()
      el.click()
    })
    await expect(page.locator('#main-content')).toBeFocused()

    await page.getByRole('link', { name: /内容规划|Content Planner/i }).click()
    await expect(page.getByRole('heading', { name: /内容规划|Content Planner/i })).toBeVisible()

    await page.getByRole('link', { name: /设置|Settings/i }).click()
    await expect(page.getByRole('heading', { name: /JSON 备份|JSON backup/i })).toBeVisible()
    await expect(page.getByText(/建议定期备份|Clearing site data/i).first()).toBeVisible()
  })

  test('creates a post from the planner and keeps it after reload', async ({ page }) => {
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /内容规划|Content Planner/i }).click()

    await page.getByRole('button', { name: /新增内容|Add content/i }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    const title = `E2E post ${Date.now()}`
    await dialog.getByPlaceholder(/请输入内容标题|Enter a content title/i).fill(title)
    await dialog.getByRole('button', { name: /创建内容|Create content/i }).click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })
    await expect(page.getByText(title)).toBeVisible()

    await page.reload()
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 })
  })

  test('opens import/export dialog with keyboard dismiss', async ({ page }) => {
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /内容规划|Content Planner/i }).click()
    await page.getByRole('button', { name: /导入 \/ 导出|Import \/ Export/i }).click()
    const dialog = page.getByRole('dialog', { name: /导入 \/ 导出|Import \/ Export/i })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /关闭|Close/i }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: /导入 \/ 导出|Import \/ Export/i }).click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('loads demo data and opens reports preview', async ({ page }) => {
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /设置|Settings/i }).click()
    const seed = page.getByRole('button', { name: /加载演示数据|Load demo data/i })
    page.once('dialog', (dialog) => void dialog.accept())
    if (await seed.isVisible()) {
      await seed.click()
      await page.waitForTimeout(800)
    }

    await page.getByRole('link', { name: /报告|Reports/i }).click()
    await expect(page.getByRole('heading', { name: '报告', exact: true })).toBeVisible()
  })
})
