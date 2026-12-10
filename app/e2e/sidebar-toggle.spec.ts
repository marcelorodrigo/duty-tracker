import { expect, test } from './support/fixtures'

test('the title-bar toggle hides and shows the sidebar in the packaged window', async ({ page }) => {
  await page.getByTestId('choose-fresh').click()
  await page.getByTestId('hourly-rate').fill('100.00')
  await page.getByTestId('save-fresh').click()
  await expect(page.getByRole('button', { name: 'New period' })).toBeVisible()

  const toggle = page.getByTestId('sidebar-collapse')
  await expect(toggle).toBeVisible()

  const box = await toggle.boundingBox()
  if (box === null) {
    throw new Error('sidebar toggle has no bounding box')
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

  await expect(page.getByTestId('sidebar-expand')).toBeVisible()
  await expect(page.locator('#app-sidebar')).toBeAttached()
  const inert = await page
    .locator('#app-sidebar')
    .evaluate((element) => element.hasAttribute('inert'))
  expect(inert).toBe(true)

  const shownBox = await page.getByTestId('sidebar-expand').boundingBox()
  if (shownBox === null) {
    throw new Error('show-sidebar toggle has no bounding box')
  }
  await page.mouse.click(shownBox.x + shownBox.width / 2, shownBox.y + shownBox.height / 2)

  await expect(page.getByTestId('sidebar-collapse')).toBeVisible()
  const shown = await page
    .locator('#app-sidebar')
    .evaluate((element) => element.hasAttribute('inert'))
  expect(shown).toBe(false)

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByTestId('sidebar-collapse')).toBeVisible()
  await page.getByTestId('sidebar-collapse').click()
  await expect(page.getByTestId('sidebar-expand')).toBeVisible()
  await page.getByTestId('sidebar-expand').click()
  await expect(page.getByTestId('sidebar-collapse')).toBeVisible()
})
