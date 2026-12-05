# Downloads every font LyricFy uses into the fonts folder next to this script.
# Run it once: right-click this file > "Run with PowerShell".
# The fonts are free Google Fonts under the SIL Open Font License, so you can host them yourself.

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here 'fonts'
New-Item -ItemType Directory -Force -Path $out | Out-Null

$css = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Black+Ops+One&family=Bowlby+One&family=Bungee&family=Creepster&family=Faster+One&family=Metal+Mania&family=Monoton&family=New+Rocker&family=Nosifer&family=Orbitron:wght@900&family=Permanent+Marker&family=Pirata+One&family=Playfair+Display:wght@700&family=Press+Start+2P&family=Righteous&family=Rubik+Glitch&family=Rubik+Mono+One&family=Rubik+Wet+Paint&family=Russo+One&family=Rye&family=Silkscreen:wght@700&family=Teko:wght@700&family=UnifrakturMaguntia&family=Inter:wght@400;600;700&display=swap'
# A modern browser user agent makes Google hand out .woff2 files.
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

Write-Host 'Getting the font list from Google Fonts...'
$text = (Invoke-WebRequest -Uri $css -UserAgent $ua -UseBasicParsing).Content

# Only the "latin" block of each font is needed.
$blocks = [regex]::Matches($text, '/\*\s*latin\s*\*/\s*@font-face\s*\{([^}]*)\}')
if ($blocks.Count -eq 0) { throw 'Google Fonts returned nothing usable. Check your internet connection and try again.' }

$n = 0
foreach ($b in $blocks) {
  $body = $b.Groups[1].Value
  $family = [regex]::Match($body, "font-family:\s*'([^']+)'").Groups[1].Value
  $weight = [regex]::Match($body, 'font-weight:\s*(\d+)').Groups[1].Value
  $url = [regex]::Match($body, 'url\(([^)]+)\)').Groups[1].Value
  if (-not $family -or -not $url) { continue }
  $name = ($family -replace '\s', '') + '-' + $weight + '.woff2'
  Write-Host "  $name"
  Invoke-WebRequest -Uri $url -UserAgent $ua -UseBasicParsing -OutFile (Join-Path $out $name)
  $n++
}

Write-Host ""
Write-Host "Done: $n font files saved in $out"
Write-Host 'Upload the fonts folder to GitHub next to index.html.'
Read-Host 'Press Enter to close'
