import { existsSync } from "fs"
import path from "path"

export function isEnvFile(filePath: string) {
  const fileName = path.basename(filePath)
  return /^\.env(\.|$)/.test(fileName)
}

// TODO: abstract this to a more generic function.
export function findExistingEnvFile(targetDir: string) {
  const variants = [
    ".env.local",
    ".env",
    ".env.development.local",
    ".env.development",
  ]

  for (const variant of variants) {
    const filePath = path.join(targetDir, variant)
    if (existsSync(filePath)) {
      return filePath
    }
  }

  return null
}

type EnvEntry = {
  value: string
  line: string
}

function parseEnvEntries(content: string) {
  const entries = new Map<string, EnvEntry>()
  const lines = content.split("\n")

  for (let i = 0; i < lines.length; i++) {
    let trimmed = lines[i].trim()

    if (!trimmed || trimmed.startsWith("#")) {
      continue
    }

    // Find the first = and split there
    const equalIndex = trimmed.indexOf("=")
    if (equalIndex === -1) {
      continue
    }

    // Support the shell-style `export KEY=value` syntax.
    const key = trimmed
      .substring(0, equalIndex)
      .trim()
      .replace(/^export\s+/, "")
    let value = trimmed.substring(equalIndex + 1).trim()

    // A quoted value that is not closed on this line spans multiple lines.
    // Only treat it as such if a closing quote is found later on.
    const quote = value[0]
    if (
      (quote === '"' || quote === "'") &&
      (value.length === 1 || !value.endsWith(quote))
    ) {
      const endIndex = lines.findIndex(
        (line, index) => index > i && line.trimEnd().endsWith(quote)
      )
      if (endIndex !== -1) {
        const block = lines.slice(i, endIndex + 1).map((line, index, all) => {
          let next = line.replace(/\r$/, "")
          if (index === 0) next = next.trimStart()
          if (index === all.length - 1) next = next.trimEnd()
          return next
        })
        trimmed = block.join("\n")
        value = trimmed.substring(trimmed.indexOf("=") + 1).trim()
        i = endIndex
      }
    }

    if (key) {
      entries.set(key, {
        value: value.replace(/^["']|["']$/g, ""),
        line: trimmed,
      })
    }
  }

  return entries
}

export function parseEnvContent(content: string) {
  const env: Record<string, string> = {}

  parseEnvEntries(content).forEach(({ value }, key) => {
    env[key] = value
  })

  return env
}

export function getNewEnvKeys(existingContent: string, newContent: string) {
  const existingEnv = parseEnvContent(existingContent)
  const newEnv = parseEnvContent(newContent)

  const newKeys = []
  for (const key of Object.keys(newEnv)) {
    if (!(key in existingEnv)) {
      newKeys.push(key)
    }
  }

  return newKeys
}

/**
 * Merge env content by appending ONLY new keys that don't exist in the existing content.
 * Existing keys are preserved with their original values.
 */
export function mergeEnvContent(existingContent: string, newContent: string) {
  const existingEnv = parseEnvContent(existingContent)
  const newEntries = parseEnvEntries(newContent)

  let result = existingContent.trimEnd()
  if (result && !result.endsWith("\n")) {
    result += "\n"
  }

  const newKeys: string[] = []
  newEntries.forEach(({ line }, key) => {
    if (!(key in existingEnv)) {
      // Keep the original line so quoting (needed for values containing
      // spaces or `#`) is preserved in the merged file.
      newKeys.push(line)
    }
  })

  if (newKeys.length > 0) {
    if (result) {
      result += "\n"
    }
    result += newKeys.join("\n")
    return result + "\n"
  }

  return result
}
