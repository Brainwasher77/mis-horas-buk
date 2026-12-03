# 🕒 Mis Horas · Buk

Web app para que cada trabajador lleve **su propia contabilidad de horas, recargos y pago** a partir de las marcaciones que **Buk Asistencia** le envía por correo, y la compare con lo que Buk le liquida.

- **Horas:** lee (solo lectura) los correos "Registro de ingreso/salida" de Buk en tu Gmail y arma tus jornadas por día: entrada · sale a comer · vuelve · salida. Los turnos que pasan la medianoche cuentan como un solo día.
- **Pago:** con tu salario base calcula las horas ordinarias, los recargos y las extras de cada quincena con la misma regla de Buk, y te dice cuánto te pagan el **20** (quincena 1–15) y el **5** (quincena 16–fin).
- **Buk (opcional y con consentimiento):** importa tus comprobantes y tus registros de horas extras y recargos **sin pedir tu contraseña**, y cruza día por día lo que marcaste contra lo que te pagaron.

> No es una herramienta oficial de Buk ni de ninguna empresa. Los cálculos son una guía; ante diferencias, consulta con talento humano.

## 🔒 Privacidad

| | |
|---|---|
| ¿Quién ve mis datos? | Solo tú. La app corre **como tú** ("Ejecutar como: usuario que accede") y guarda todo en el almacenamiento privado de **tu** cuenta de Google (`PropertiesService.getUserProperties`). El dueño del script no tiene acceso. |
| ¿Qué permisos pide? | `gmail.readonly` (leer, no enviar ni borrar) y tu correo para mostrar con qué cuenta entraste. |
| ¿Pide mi contraseña de Buk? | **Nunca.** El importador es un marcador que corre dentro de Buk con la sesión que tú ya abriste y solo lee lo que tú ves. Elimina la cédula antes de copiar los datos. |
| ¿Se puede borrar? | Sí: *Ajustes › Borrar todos mis datos* y *Buk › Desconectar*. |

## 📐 Regla de cálculo (verificada contra comprobantes reales de Buk)

| Concepto | Regla |
|---|---|
| Valor hora | Salario base ÷ 210 h (42 h semanales × 5) |
| Horas ordinarias | Hasta **7 h por día** (42 h ÷ 6 días). Se pagan como "Salario por horas" |
| Horas extra | Lo que pase de 7 h en la jornada |
| Nocturno | 7:00 p. m. – 6:00 a. m. (Ley 2466 de 2025, desde el 25 dic 2025) |
| Dominical/festivo | Según el día calendario de cada minuto; festivos de Colombia por Ley Emiliani |
| Fecha del turno | La del inicio, aunque termine al día siguiente |
| Factores (como en Buk) | RN 0,35 · RDF 0,90 · RNF 2,25 · ED 1,25 · EN 1,75 · EDF 2,15 · ENF 2,65 (editables en Ajustes) |
| Pagos | 1–15 → día 20 · 16–fin → día 5 del mes siguiente |

Con un comprobante real de la 2ª quincena de noviembre de 2026, el cálculo dio **igual al peso** en salario por horas, recargos y extras (ver `test/motor.test.js`).

## 🚀 Usarla (compañeros)

Abre el link de la app, inicia sesión con tu Gmail y acepta los permisos. Guía paso a paso: [docs/GUIA-COMPANEROS.md](docs/GUIA-COMPANEROS.md).

## 🛠️ Desarrollo

```
src/
  Code.gs           servidor Apps Script (Gmail solo lectura, almacenamiento por usuario)
  Index.html        interfaz + motor de cálculo (entre // <motor> y // </motor>)
  appsscript.json   manifiesto: scopes y modo web app multiusuario
bookmarklet/
  importar-buk.js   código legible del marcador "Importar desde Buk"
scripts/build.js    minifica el marcador y lo incrusta en Index.html
test/motor.test.js  pruebas del motor (npm test)
```

```bash
npm install
npm run build     # incrusta el marcador en src/Index.html
npm test          # pruebas del motor
```

### Publicar con clasp (opcional)

1. Activa la API de Apps Script en <https://script.google.com/home/usersettings>.
2. `npx @google/clasp login`
3. Copia `.clasp.json.example` a `.clasp.json` y pon el `scriptId` del proyecto.
4. `npm run push` (build + `clasp push`) y luego, en el editor, *Implementar › Gestionar implementaciones › Editar › Versión nueva* (o `DEPLOYMENT_ID=... npm run deploy`).

La implementación debe quedar como **Ejecutar como: usuario que accede** y **Acceso: cualquier usuario con cuenta de Google** (ya viene en `appsscript.json`).

## Licencia

MIT
