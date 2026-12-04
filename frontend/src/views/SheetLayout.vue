<!--
  Rubrique « GoogleSheet » (/googlesheet) : menu à gauche, Tutorial (/googlesheet/tutorial, comment créer et remplir
  la feuille), Connection (/googlesheet, brancher la feuille, Tout actualiser, voir les onglets) et Demo
  (/googlesheet/demo, essayer Charts avec une feuille de démo) ; page choisie à droite. Noms des entrées toujours en anglais (i18n/menu.js). Contenu large : le tableau des onglets a besoin de place.
  Ouverte aux membres (lib/access.js). Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.sheet" :items="MENU" :width="WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { DEMO_PATH } from '../lib/demo.js'

const WIDTH = { column: 'lg:w-48', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const MENU = [
  { key: 'tutorial', to: '/googlesheet/tutorial', title: MENU_NAMES.tutorial },
  { key: 'connection', to: '/googlesheet', title: MENU_NAMES.connection },
  { key: 'demo', to: DEMO_PATH, title: MENU_NAMES.demo },
]
</script>
