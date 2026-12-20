<template>
  <div class="min-h-screen md:h-screen flex flex-col md:flex-row bg-[var(--bg)] text-[var(--text)]">
    <aside class="hidden md:block md:w-1/2 lg:w-[58%] md:h-full relative overflow-hidden">
      <slot name="hero" />
    </aside>

    <main class="w-full md:w-1/2 lg:w-[42%] md:min-w-[420px] min-h-screen md:min-h-0 md:h-full overflow-y-auto bg-[var(--bg)] flex items-center justify-center px-6 py-4">
      <div class="w-full max-w-[19rem] my-auto">
        <slot />
      </div>
    </main>
  </div>
</template>
