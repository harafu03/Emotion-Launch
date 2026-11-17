<script setup lang="ts">
import PageHeader from "@/components/PageHeader.vue";
</script>
<template>
  <section class="card">
    <PageHeader
      title="잠시 길을 벗어났네요"
      description="찾으시는 페이지가 없어요. 마음 쉼터에서 다시 시작해 주세요."
    /><RouterLink to="/" class="btn btn-primary">홈으로</RouterLink>
  </section>
</template>
