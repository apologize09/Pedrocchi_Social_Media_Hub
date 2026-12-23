import { readFile } from 'node:fs/promises'

import { expect, test, type Download, type Page } from '@playwright/test'

async function waitForWorkspace(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: /主导航|Main/i })).toBeVisible()
  await expect(page.getByText(/Pedrocchi/i).first()).toBeVisible({ timeout: 20_000 })
}

async function openPlanner(page: Page) {
  await page.getByRole('link', { name: /内容规划|Content Planner/i }).click()
  await expect(
    page.getByRole('heading', { name: /内容规划|Content Planner/i }),
  ).toBeVisible()
  await expect(page.getByText(/\[demo\]/).first()).toBeVisible({ timeout: 20_000 })
}

async function createPlannerPost(page: Page, title: string) {
  await page.getByRole('button', { name: /新增内容|Add content/i }).click()
  const dialog = page.getByRole('dialog', { name: /新增内容|Add content/i })
  await expect(dialog).toBeVisible()
  await dialog.getByPlaceholder(/请输入内容标题|Enter a content title/i).fill(title)
  const createButton = dialog.getByRole('button', { name: /创建内容|Create content/i })
  await expect(createButton).toBeEnabled()
  await createButton.click()
  await expect(dialog).toBeHidden({ timeout: 20_000 })
  await expect(page.getByText(title, { exact: true })).toBeVisible()
}

async function readDownloadText(download: Download) {
  const path = await download.path()
  if (path) return readFile(path, 'utf8')
  const fallback = test.info().outputPath(download.suggestedFilename())
  await download.saveAs(fallback)
  return readFile(fallback, 'utf8')
}

test.describe('Phase 6 critical paths', () => {
  test('boots workspace, navigates shell, and skips to main content', async ({
    page,
  }) => {
    await waitForWorkspace(page)

    const skip = page.locator('a[href="#main-content"]')
    await expect(skip).toHaveCount(1)
    await skip.evaluate((el: HTMLAnchorElement) => {
      el.focus()
      el.click()
    })
    await expect(page.locator('#main-content')).toBeFocused()

    await page.getByRole('link', { name: /内容规划|Content Planner/i }).click()
    await expect(
      page.getByRole('heading', { name: /内容规划|Content Planner/i }),
    ).toBeVisible()

    await page.getByRole('link', { name: /设置|Settings/i }).click()
    await expect(
      page.getByRole('heading', { name: /JSON 备份|JSON backup/i }),
    ).toBeVisible()
    await expect(page.getByText(/建议定期备份|定期导出备份|Export backups regularly/i).first()).toBeVisible()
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

  test('soft-deletes a planner post and restores it with undo', async ({ page }) => {
    await waitForWorkspace(page)
    await openPlanner(page)

    const title = `E2E undo ${Date.now()}`
    await createPlannerPost(page, title)
    await page.getByPlaceholder(/搜索标题|Search title/i).fill(title)
    await expect(page.getByText(title, { exact: true })).toBeVisible()

    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: /^删除$|^Delete$/ }).click()
    await expect(page.getByText(title, { exact: true })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /撤销删除|Undo delete/i }),
    ).toBeVisible()

    await page.getByRole('button', { name: /撤销删除|Undo delete/i }).click()
    await expect(page.getByText(title, { exact: true })).toBeVisible()
  })

  test('imports a CSV row only after explicit confirmation', async ({ page }) => {
    await waitForWorkspace(page)
    await openPlanner(page)

    const title = `E2E import ${Date.now()}`
    const csv = `title,platforms,contentType,status\n${title},instagram,reel,draft\n`

    await page.getByRole('button', { name: /导入 \/ 导出|Import \/ Export/i }).click()
    const dialog = page.getByRole('dialog', { name: /导入 \/ 导出|Import \/ Export/i })
    await expect(dialog).toBeVisible()
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'e2e-import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv),
    })
    await expect(dialog.getByText(title, { exact: true })).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: /确认导入|Confirm import/i }),
    ).toBeEnabled()

    await dialog.getByRole('button', { name: /关闭|Close/i }).click()
    await expect(dialog).toBeHidden()
    await page.getByPlaceholder(/搜索标题|Search title/i).fill(title)
    await expect(page.getByText(title, { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: /导入 \/ 导出|Import \/ Export/i }).click()
    await expect(dialog).toBeVisible()
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'e2e-import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv),
    })
    await expect(dialog.getByText(title, { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: /确认导入|Confirm import/i }).click()
    await expect(dialog.getByText(/导入完成: \+1|Import finished: \+1/i)).toBeVisible({
      timeout: 20_000,
    })
    await dialog.getByRole('button', { name: /关闭|Close/i }).click()
    await expect(page.getByText(title, { exact: true })).toBeVisible()
  })

  test('exports only the currently filtered planner rows', async ({ page }) => {
    await waitForWorkspace(page)
    await openPlanner(page)

    const stamp = Date.now()
    const keepTitle = `E2E keep ${stamp}`
    const dropTitle = `E2E drop ${stamp}`
    await createPlannerPost(page, keepTitle)
    await createPlannerPost(page, dropTitle)

    await page.getByPlaceholder(/搜索标题|Search title/i).fill(keepTitle)
    await expect(page.getByText(keepTitle, { exact: true })).toBeVisible()
    await expect(page.getByText(dropTitle, { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: /导入 \/ 导出|Import \/ Export/i }).click()
    const dialog = page.getByRole('dialog', { name: /导入 \/ 导出|Import \/ Export/i })
    await expect(
      dialog.getByText(/将导出 1 个平台帖|Will export 1 platform/i),
    ).toBeVisible()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: /导出 CSV|Export CSV/i }).click(),
    ])
    const csv = await readDownloadText(download)
    expect(csv).toContain(keepTitle)
    expect(csv).not.toContain(dropTitle)
  })

  test('shows overview KPI totals from seeded published metrics', async ({ page }) => {
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /总览|Overview/i }).click()
    await expect(page.getByRole('heading', { name: /总览|Overview/i })).toBeVisible()

    const contentCard = page
      .locator('article')
      .filter({ hasText: /内容数|Content units/i })
    const viewsCard = page.locator('article').filter({ hasText: /观看合计|Total views/i })
    const reachCard = page.locator('article').filter({ hasText: /触达合计|Total reach/i })
    const impressionsCard = page
      .locator('article')
      .filter({ hasText: /曝光合计|Total impressions/i })

    await expect(contentCard.locator('p').nth(1)).toHaveText(/[1-9][\d,]*/)
    await expect(viewsCard.locator('p').nth(1)).toHaveText(/[1-9][\d,]*/)
    await expect(reachCard.locator('p').nth(1)).toHaveText(/[1-9][\d,]*/)
    await expect(impressionsCard.locator('p').nth(1)).toHaveText(/[1-9][\d,]*/)
  })

  test('opens a report preview and triggers PDF print', async ({ page }) => {
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /报告|Reports/i }).click()
    await expect(page.getByRole('heading', { name: '报告', exact: true })).toBeVisible()
    await expect(
      page.getByRole('heading', { name: /报告预览|Report preview/i }),
    ).toBeVisible()
    await expect(page.locator('#report-print-root')).toBeVisible()

    await page.evaluate(() => {
      const printWindow = window as Window & { __printCalls?: number }
      printWindow.__printCalls = 0
      window.print = () => {
        printWindow.__printCalls = (printWindow.__printCalls ?? 0) + 1
      }
    })
    await page.getByRole('button', { name: /导出 PDF|Export PDF/i }).click()
    await expect
      .poll(async () =>
        page.evaluate(
          () => (window as Window & { __printCalls?: number }).__printCalls ?? 0,
        ),
      )
      .toBe(1)
  })

  test('exports a JSON backup and restores it over later workspace changes', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await waitForWorkspace(page)
    await page.getByRole('link', { name: /设置|Settings/i }).click()
    await expect(
      page.getByRole('heading', { name: /JSON 备份|JSON backup/i }),
    ).toBeVisible()

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /导出 JSON 备份|Export JSON backup/i }).click(),
    ])
    const backupPath = test.info().outputPath('workspace-backup.json')
    await backupDownload.saveAs(backupPath)
    await expect(page.getByText(/备份已下载|Backup downloaded/i)).toBeVisible()

    await openPlanner(page)
    const extraTitle = `E2E restore extra ${Date.now()}`
    await createPlannerPost(page, extraTitle)

    await page.getByRole('link', { name: /设置|Settings/i }).click()
    await page.locator('input[accept*="json"]').setInputFiles(backupPath)
    await expect(page.getByText(/恢复预览|Restore preview/i)).toBeVisible()
    await expect(page.getByText(/已通过|Verified/i)).toBeVisible()

    const [preRestoreDownload] = await Promise.all([
      page.waitForEvent('download'),
      page
        .getByRole('button', { name: /确认替换并恢复|Confirm replace and restore/i })
        .click(),
    ])
    expect(preRestoreDownload.suggestedFilename()).toMatch(/pre-restore/)
    await expect(page.getByText(/备份已恢复|Backup restored/i)).toBeVisible()
    await expect(
      page.getByRole('heading', { name: /JSON 备份|JSON backup/i }),
    ).toBeVisible({
      timeout: 20_000,
    })

    await openPlanner(page)
    await page.getByPlaceholder(/搜索标题|Search title/i).fill(extraTitle)
    await expect(page.getByText(extraTitle, { exact: true })).toHaveCount(0)
    await page.getByPlaceholder(/搜索标题|Search title/i).fill('[demo] Espresso Reel')
    await expect(page.getByText(/\[demo\] Espresso Reel/)).toBeVisible()
  })
})
