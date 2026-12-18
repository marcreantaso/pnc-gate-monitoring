import { computed, ref, watch } from 'vue'

export function usePagination(itemsRef, pageSize = 6) {
  const currentPage = ref(1)

  const totalItems = computed(() => itemsRef.value.length)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize)))

  watch(totalPages, (nextTotal) => {
    if (currentPage.value > nextTotal) {
      currentPage.value = nextTotal
    }
  })

  const paginatedItems = computed(() => {
    const start = (currentPage.value - 1) * pageSize
    return itemsRef.value.slice(start, start + pageSize)
  })

  const rangeStart = computed(() => (totalItems.value === 0 ? 0 : (currentPage.value - 1) * pageSize + 1))
  const rangeEnd = computed(() => Math.min(currentPage.value * pageSize, totalItems.value))

  function goToPage(page) {
    currentPage.value = Math.min(Math.max(1, page), totalPages.value)
  }

  function prevPage() {
    goToPage(currentPage.value - 1)
  }

  function nextPage() {
    goToPage(currentPage.value + 1)
  }

  return {
    currentPage,
    totalItems,
    totalPages,
    paginatedItems,
    rangeStart,
    rangeEnd,
    goToPage,
    prevPage,
    nextPage,
  }
}
