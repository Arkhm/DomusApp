# Demonstração local — morador e administrador

Use a API de desenvolvimento em `http://127.0.0.1:3333`. No Postman, selecione **Authorization → Bearer Token** para os casos autenticados. Nos exemplos em PowerShell, substitua os marcadores por tokens de duas contas fictícias do banco local, uma de morador sem a flag de síndico e uma de administrador. A saída mostra apenas o código HTTP.

```powershell
# Sem sessão: 401
curl.exe -sS -o NUL -w "%{http_code}\n" http://127.0.0.1:3333/users

# Morador autenticado no próprio perfil: 200
curl.exe -sS -o NUL -w "%{http_code}\n" -H "Authorization: Bearer JWT_FICTICIO_MORADOR" http://127.0.0.1:3333/auth/me

# Mesmo morador na lista de usuários: 403
curl.exe -sS -o NUL -w "%{http_code}\n" -H "Authorization: Bearer JWT_FICTICIO_MORADOR" http://127.0.0.1:3333/users

# Administrador na mesma lista: 200
curl.exe -sS -o NUL -w "%{http_code}\n" -H "Authorization: Bearer JWT_FICTICIO_ADMIN" http://127.0.0.1:3333/users
```
