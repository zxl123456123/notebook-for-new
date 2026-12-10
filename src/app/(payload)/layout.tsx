import config from '@payload-config'
import '@payloadcms/next/css'
import '../ui-theme.css'
import './admin-theme.css'
import { handleServerFunctions, RootLayout } from '@payloadcms/next/layouts'
import type { ServerFunctionClient } from 'payload'
import type { ReactNode } from 'react'
import { importMap } from './admin/importMap.js'

const serverFunction: ServerFunctionClient = async function (args) {
  'use server'
  return handleServerFunctions({ ...args, config, importMap })
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RootLayout config={config} htmlProps={{ className: 'payload-admin' }} importMap={importMap} serverFunction={serverFunction}>
      {children}
    </RootLayout>
  )
}
