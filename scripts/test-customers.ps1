# Smoke test dos endpoints de cadastro de clientes.
# Uso: powershell -File scripts\test-customers.ps1
# Opcional: API_URL, ADMIN_EMAIL e ADMIN_PASSWORD (variáveis de ambiente).
$ErrorActionPreference = 'Stop'
$base = if ($env:API_URL) { $env:API_URL } else { 'http://localhost:3000/api' }
$adminEmail = if ($env:ADMIN_EMAIL) { $env:ADMIN_EMAIL } else { 'admin@bigasup.local' }
$adminPassword = if ($env:ADMIN_PASSWORD) { $env:ADMIN_PASSWORD } else { 'Senha@123' }

function Req {
  param(
    [string]$Method,
    [string]$Path,
    [string]$Token,
    [object]$Body
  )
  $headers = @{}
  if ($Token) { $headers['Authorization'] = "Bearer $Token" }
  $params = @{
    Uri = "$base$Path"
    Method = $Method
    Headers = $headers
    TimeoutSec = 20
    UseBasicParsing = $true
  }
  if ($null -ne $Body) {
    $params['ContentType'] = 'application/json'
    $params['Body'] = ($Body | ConvertTo-Json -Depth 6 -Compress)
  }
  try {
    $r = Invoke-WebRequest @params
    $parsed = $null
    try { $parsed = $r.Content | ConvertFrom-Json } catch {}
    return [pscustomobject]@{ Status = [int]$r.StatusCode; Body = $parsed }
  } catch {
    $code = 0
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    $msg = $_.ErrorDetails.Message
    try { $msg = $msg | ConvertFrom-Json } catch {}
    return [pscustomobject]@{ Status = $code; Body = $msg }
  }
}

function Check {
  param([string]$Name, [int]$Expected, [object]$Result)
  $actual = $Result.Status
  $flag = if ($actual -eq $Expected) { 'OK  ' } else { 'FAIL' }
  Write-Host "$flag $Name -> esperado $Expected, obtido $actual"
  if ($actual -ne $Expected) { Write-Host ("     resposta: " + ($Result.Body | ConvertTo-Json -Depth 6 -Compress)) }
  return ($actual -eq $Expected)
}

$results = @()
$suffix = [DateTime]::UtcNow.ToString('HHmmss')

# 1) Cadastro público normaliza e-mail
$emailPublic = "Cliente.$suffix@Exemplo.COM"
$r = Req -Method Post -Path '/auth/register' -Body @{
  email = "  $emailPublic  "; name = '  Cliente Publico  '
  password = 'Senha@123'; phone = '11999990000'; company = '  Empresa Teste  '
}
$results += Check 'POST /auth/register (cadastro cliente)' 201 $r
$publicToken = $r.Body.accessToken
$publicId = $r.Body.user.id
"     email gravado=$($r.Body.user.email) name=$($r.Body.user.name) role=$($r.Body.user.role)"

# 2) Duplicata com caixa diferente -> 409
$r = Req -Method Post -Path '/auth/register' -Body @{
  email = $emailPublic.ToLower(); name = 'Duplicado'; password = 'Senha@123'
}
$results += Check 'POST /auth/register duplicado (email normalizado)' 409 $r

# 3) Senha fraca -> 400
$r = Req -Method Post -Path '/auth/register' -Body @{
  email = "fraca.$suffix@exemplo.com"; name = 'Senha Fraca'; password = '123'
}
$results += Check 'POST /auth/register senha fraca' 400 $r

# 4) Cliente não pode listar/gestionar clientes
$r = Req -Method Get -Path '/users' -Token $publicToken
$results += Check 'GET /users como CUSTOMER (negado)' 403 $r
$r = Req -Method Post -Path '/users' -Token $publicToken -Body @{
  email = "negado.$suffix@exemplo.com"; name = 'Negado'; password = 'Senha@123'
}
$results += Check 'POST /users como CUSTOMER (negado)' 403 $r

# 5) Login staff
$admin = Req -Method Post -Path '/auth/login' -Body @{ email=$adminEmail; password=$adminPassword }
$results += Check 'POST /auth/login (admin)' 201 $admin
$adminToken = $admin.Body.accessToken

# 6) Lista paginada/filtrada
$r = Req -Method Get -Path '/users?page=1&limit=5' -Token $adminToken
$results += Check 'GET /users paginado (admin)' 200 $r
"     total=$($r.Body.total) paginas=$($r.Body.totalPages) itens=$($r.Body.items.Count) roles=$(($r.Body.items | Select-Object -ExpandProperty role -Unique) -join ',')"

$r = Req -Method Get -Path "/users?search=$suffix" -Token $adminToken
$results += Check 'GET /users?search (admin)' 200 $r
"     encontrados=$($r.Body.total)"

$r = Req -Method Get -Path '/users?page=0' -Token $adminToken
$results += Check 'GET /users?page=0 (validacao)' 400 $r

# 7) Criação via staff
$r = Req -Method Post -Path '/users' -Token $adminToken -Body @{
  email = "Staff.$suffix@Exemplo.COM"; name = 'Cliente Via Staff'
  password = 'Senha@123'; phone = '11888880000'; company = 'Empresa Staff'
}
$results += Check 'POST /users (admin cria cliente)' 201 $r
$staffId = $r.Body.id
"     email gravado=$($r.Body.email) role=$($r.Body.role) ativo=$($r.Body.active)"

# 8) Detalhe
$r = Req -Method Get -Path "/users/$staffId" -Token $adminToken
$results += Check 'GET /users/:id' 200 $r

$r = Req -Method Get -Path '/users/00000000-0000-0000-0000-000000000000' -Token $adminToken
$results += Check 'GET /users/:id inexistente' 404 $r

# 9) Staff não mexe em usuário interno
$r = Req -Method Get -Path "/users/$($admin.Body.user.id)" -Token $adminToken
$results += Check 'GET /users/:id de ADMIN (negado)' 404 $r

# 10) Atualização e duplicata de e-mail
$r = Req -Method Patch -Path "/users/$staffId" -Token $adminToken -Body @{
  name = 'Cliente Atualizado'; email = "atualizado.$suffix@exemplo.com"; company = 'Nova Empresa'
}
$results += Check 'PATCH /users/:id' 200 $r
"     name=$($r.Body.name) email=$($r.Body.email) company=$($r.Body.company)"

$r = Req -Method Patch -Path "/users/$staffId" -Token $adminToken -Body @{ email=$emailPublic }
$results += Check 'PATCH /users/:id email duplicado' 409 $r

# 11) Desativar / reativar (soft delete)
$r = Req -Method Delete -Path "/users/$staffId" -Token $adminToken
$results += Check 'DELETE /users/:id (soft delete)' 200 $r
"     ativo=$($r.Body.active)"

$r = Req -Method Get -Path "/users?active=false&search=$suffix" -Token $adminToken
$results += Check 'GET /users?active=false' 200 $r
"     inativos=$($r.Body.total)"

$r = Req -Method Patch -Path "/users/$staffId" -Token $adminToken -Body @{ active=$true }
$results += Check 'PATCH /users/:id reativar' 200 $r
"     ativo=$($r.Body.active)"

$r = Req -Method Delete -Path "/users/$($admin.Body.user.id)" -Token $adminToken
$results += Check 'DELETE /users/:id a si mesmo (negado)' 400 $r

# 12) Troca de senha do próprio perfil
$r = Req -Method Patch -Path '/users/me/password' -Token $publicToken -Body @{
  currentPassword='errada'; newPassword='NovaSenha@123'
}
$results += Check 'PATCH /users/me/password senha atual errada' 401 $r

$r = Req -Method Patch -Path '/users/me/password' -Token $publicToken -Body @{
  currentPassword='Senha@123'; newPassword='NovaSenha@123'
}
$results += Check 'PATCH /users/me/password' 200 $r

$r = Req -Method Post -Path '/auth/login' -Body @{ email=$emailPublic; password='NovaSenha@123' }
$results += Check 'POST /auth/login com nova senha' 201 $r

# 13) Atualização do próprio perfil
$r = Req -Method Patch -Path '/users/me' -Token $publicToken -Body @{ name='Meu Nome Novo'; phone='11777770000' }
$results += Check 'PATCH /users/me' 200 $r
"     name=$($r.Body.name) phone=$($r.Body.phone)"

""
$okCount = ($results | Where-Object { $_ -eq $true }).Count
"TOTAL: $okCount/$($results.Count) verificacoes passaram"
