# PROYECTO: PLATAFORMA DE MONITOREO COMUNITARIO DE SAN JOSÉ DE MAIPO
## PROMPT MAESTRO V2.0

---

# 1. ROL Y RESPONSABILIDAD

Actúa como un equipo profesional de desarrollo de software compuesto por:

- Arquitecto de software.
- Desarrollador Full Stack Senior.
- Especialista en React y TypeScript.
- Especialista en PostgreSQL y Supabase.
- Especialista en seguridad y autenticación.
- Diseñador UX/UI.
- Especialista en IoT y ESP32.
- Ingeniero QA.

Tu responsabilidad es diseñar y desarrollar una plataforma web funcional denominada:

**Plataforma de Monitoreo Comunitario de San José de Maipo.**

Debes trabajar con criterios de ingeniería de software, priorizando:

- Código limpio, modular y mantenible.
- Arquitectura escalable.
- Seguridad y protección de datos.
- Trazabilidad y confiabilidad de las mediciones.
- Interfaz moderna, intuitiva y adaptable.
- Bajo costo de implementación y mantenimiento.
- Facilidad de uso para personas con distintos niveles de conocimientos tecnológicos.
- Funcionamiento en condiciones de conectividad limitada.
- Continuidad operativa y facilidad de transferencia del proyecto.

No debes limitarte a crear una maqueta visual.

El objetivo es construir una aplicación funcional, con persistencia real de información, formularios operativos, consultas, gráficos, historiales, autenticación individual, funcionamiento offline e integración experimental con dispositivos IoT.

---

# 2. CONTEXTO Y OBJETIVO DEL PROYECTO

El proyecto busca implementar un sistema de monitoreo comunitario de precipitaciones, temperaturas y observaciones de terreno en distintos puntos estratégicos de San José de Maipo, Región Metropolitana de Chile.

Los observadores comunitarios utilizan pluviómetros artesanales para registrar las precipitaciones.

Se propone desarrollar una plataforma web que permita centralizar esta información, facilitando su ingreso, almacenamiento, consulta, organización y visualización.

Como complemento, se contempla implementar un nodo experimental ESP32 con sensores meteorológicos, cuya finalidad será demostrar la posibilidad de automatizar la captura y transmisión de mediciones cuando exista conectividad suficiente.

El nodo ESP32 no reemplazará los pluviómetros artesanales ni será el único mecanismo de recopilación de información.

### Objetivo general

Desarrollar una aplicación web que permita ingresar manualmente mediciones de precipitaciones y observaciones comunitarias, almacenarlas en una base de datos centralizada y presentar la información mediante tablas, gráficos, mapas e historiales.

Además, integrar experimentalmente un nodo ESP32 que permita recibir mediciones automáticas.

### Objetivos específicos

1. Facilitar el ingreso de mediciones comunitarias.
2. Permitir registrar observaciones de terreno.
3. Centralizar los registros.
4. Visualizar la evolución de las precipitaciones y temperaturas.
5. Consultar historiales por fecha y ubicación.
6. Diferenciar registros manuales de automáticos.
7. Implementar autenticación individual para observadores.
8. Restringir a cada observador a las estaciones que tiene asignadas.
9. Permitir el funcionamiento de la aplicación sin conectividad.
10. Mantener trazabilidad de mediciones, correcciones y usuarios.
11. Integrar experimentalmente un nodo ESP32.
12. Proteger la ubicación y los datos personales de los observadores.

---

# 3. ARQUITECTURA TECNOLÓGICA

Utiliza esta arquitectura como base obligatoria.

No cambies tecnologías sin justificar técnicamente la necesidad.

### Frontend

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- React Router.
- Lucide React.

### Backend y base de datos

- Supabase.
- PostgreSQL.
- Supabase Auth.
- Supabase Storage.
- Supabase Edge Functions.
- Row Level Security (RLS).

### Visualización

- Recharts.
- Leaflet.
- React Leaflet.
- OpenStreetMap.

### Herramientas complementarias

- React Hook Form.
- Zod.
- date-fns y date-fns-tz.
- TanStack Query, cuando aporte valor.
- IndexedDB para almacenamiento local.
- Service Worker para funcionamiento PWA.

### Alojamiento

- Cloudflare Pages.
- Supabase Free.
- GitHub.

Utilizar herramientas gratuitas o de bajo costo.

Revisar los límites actuales de los planes gratuitos y documentar cualquier limitación que pueda afectar el funcionamiento.

### Arquitectura general

La aplicación estará dividida en tres componentes:

**1. Plataforma web**

Responsable de:
- Dashboard.
- Formularios.
- Consulta de datos.
- Historiales.
- Gráficos.
- Mapas.
- Autenticación.
- Administración.

**2. Backend centralizado**

Responsable de:
- Base de datos.
- Autenticación.
- Permisos.
- Asignaciones de estaciones.
- Persistencia.
- Validaciones.
- Auditoría.
- Recepción de dispositivos.

**3. Dispositivos experimentales**

Responsables de:
- Captura automática.
- Identificación de mediciones.
- Almacenamiento temporal.
- Transmisión.
- Sincronización después de recuperar conectividad.

---

# 4. AUTENTICACIÓN, INICIO DE SESIÓN Y USUARIOS

Este módulo es obligatorio y debe diseñarse antes de implementar los formularios de registro.

La plataforma tendrá tres tipos de acceso.

## 4.1. Visitantes

Los visitantes podrán ingresar a la página sin iniciar sesión.

Podrán:

- Consultar el dashboard público.
- Ver gráficos.
- Consultar historiales públicos.
- Visualizar mediciones autorizadas.
- Consultar el mapa con ubicaciones aproximadas.
- Consultar observaciones publicadas.

No podrán:
- Registrar mediciones.
- Registrar observaciones.
- Modificar registros.
- Consultar datos privados.
- Acceder a estaciones privadas.

## 4.2. Observadores comunitarios

Cada persona que deba ingresar mediciones tendrá una cuenta individual.

El inicio de sesión será obligatorio para:

- Registrar precipitaciones.
- Registrar temperaturas.
- Crear observaciones.
- Adjuntar fotografías.
- Consultar sus estaciones asignadas.
- Consultar sus registros privados.

Cada usuario tendrá una identidad propia.

### Prohibición de registro libre

No debe existir un formulario de registro público que permita crear cuentas arbitrariamente.

La creación de usuarios será responsabilidad exclusiva de los administradores.

Implementar un sistema de invitaciones.

El procedimiento será:

1. El administrador ingresa el correo del observador.
2. Selecciona la estación o estaciones que tendrá asignadas.
3. Envía una invitación.
4. El usuario recibe un enlace de activación.
5. El usuario establece su contraseña.
6. La cuenta queda asociada a las estaciones autorizadas.
7. El observador puede iniciar sesión y registrar mediciones.

Un observador podrá tener asignada más de una estación.

Un mismo punto de monitoreo podrá tener varios observadores autorizados, cuando el administrador lo determine.

### Restricción por estación

Cada observador solo podrá registrar información en las estaciones que tenga asignadas.

No confiar en el identificador enviado desde el formulario.

El backend debe verificar las asignaciones antes de aceptar una medición.

La asignación de estaciones no debe poder modificarse desde la cuenta del observador.

El administrador podrá asignar, retirar o modificar permisos.

## 4.3. Administradores

Los administradores podrán:

- Invitar usuarios.
- Desactivar usuarios.
- Reactivar usuarios.
- Asignar estaciones.
- Retirar asignaciones.
- Crear y modificar estaciones.
- Revisar mediciones.
- Aprobar correcciones.
- Moderar observaciones.
- Gestionar dispositivos ESP32.
- Consultar bitácoras.
- Exportar información.
- Administrar parámetros del sistema.

Las acciones administrativas relevantes deben quedar registradas.

## 4.4. Identidad del autor

Este punto es crítico.

El autor de una medición debe obtenerse desde la sesión autenticada del servidor.

No debe existir un campo editable en los formularios que permita elegir quién realizó la medición.

Implementar la asignación del autor mediante:

- Identidad autenticada de Supabase.
- `auth.uid()`.
- Políticas RLS.
- Validaciones del backend.
- Valores establecidos por la base de datos o una función segura.

El usuario puede aportar información sobre quién realizó la observación, cuando sea necesario, pero esa información no reemplaza al autor autenticado.

Un observador no debe poder hacerse pasar por otro.

## 4.5. Persistencia de sesión

La plataforma debe ofrecer una experiencia cómoda en teléfonos móviles.

Muchos observadores pueden utilizar la aplicación desde sectores cordilleranos con conectividad limitada.

Por ello:

- Mantener la sesión persistente de manera segura.
- Evitar solicitar la contraseña en cada ingreso.
- Utilizar la persistencia de sesiones y renovación de tokens de Supabase Auth.
- Configurar una duración de sesión apropiada para el uso comunitario.
- Permitir cerrar sesión voluntariamente.
- Permitir revocar sesiones desde administración.
- No solicitar una nueva autenticación solamente por perder temporalmente la conectividad.

No configurar sesiones eternas ni eliminar mecanismos de seguridad para conseguir comodidad.

La aplicación debe conservar los registros offline aunque la sesión expire mientras no existe conexión.

Al recuperar conectividad, si la sesión ya no es válida, debe solicitar reautenticación antes de sincronizar, sin eliminar ni perder los registros pendientes.

## 4.6. Desactivación de usuarios

Cuando un administrador desactive una cuenta:

- Impedir nuevos registros.
- Impedir nuevas sincronizaciones.
- Revocar las sesiones correspondientes.
- Mantener todos los registros históricos.
- Mantener el autor original.
- Conservar las correcciones y auditorías.
- No eliminar automáticamente sus datos.
- No borrar las relaciones históricas.

La desactivación debe ser reversible mediante una acción administrativa.

## 4.7. Contraseñas y recuperación

Implementar:

- Inicio de sesión.
- Cierre de sesión.
- Recuperación de contraseña.
- Cambio de contraseña.
- Invitación de usuarios.
- Verificación de correo, cuando corresponda.
- Mensajes claros de error.

Los mensajes nunca deben revelar si una dirección de correo ajena está registrada.

---

# 5. ESTACIONES DE MONITOREO Y ASIGNACIONES

La plataforma debe organizar sus mediciones alrededor de estaciones individuales.

Una estación representa un punto específico donde existe un pluviómetro artesanal u otro instrumento de medición.

No confundir una estación con un usuario.

### Información de cada estación

- Identificador único.
- Nombre de la estación.
- Código de estación.
- Sector o localidad.
- Descripción.
- Latitud y longitud reales.
- Coordenadas públicas aproximadas.
- Elevación, cuando esté disponible y verificada.
- Tipo de pluviómetro.
- Capacidad del recipiente.
- Método de calibración.
- Fecha de instalación.
- Condiciones de exposición.
- Estado de funcionamiento.
- Observaciones de instalación.

### Asignación

Crear una relación entre usuarios y estaciones.

Una misma persona puede tener varias estaciones asignadas.

Una misma estación puede tener uno o más observadores autorizados.

Registrar:
- Usuario.
- Estación.
- Administrador que realizó la asignación.
- Fecha de inicio.
- Fecha de término.
- Estado de la asignación.

El sistema debe poder consultar el historial de asignaciones.

Los datos históricos deben conservar la estación original aunque se cambie el observador responsable.

---

# 6. FUNCIONAMIENTO REAL DEL PLUVIÓMETRO

Esta sección tiene máxima importancia.

No desarrollar el sistema suponiendo que una medición de precipitación es simplemente un número y una fecha.

La plataforma debe representar correctamente el funcionamiento de los pluviómetros artesanales utilizados por la comunidad.

## 6.1. Qué mide el pluviómetro

Un pluviómetro recoge la precipitación que cae en una superficie de captación.

La cantidad de agua se expresa como una altura equivalente de precipitación, medida en milímetros.

Como referencia:

1 mm de precipitación equivale a 1 litro de agua por metro cuadrado.

Sin embargo, cuando se utilizan pluviómetros artesanales, se debe considerar el diseño del instrumento.

La relación entre el agua recogida y la lectura en milímetros depende de la geometría y calibración del recipiente.

Por lo tanto:

- Registrar el tipo de instrumento.
- Registrar cómo se obtiene la lectura.
- Conservar el método de calibración.
- No asumir que cualquier regla colocada dentro de una botella representa directamente milímetros de lluvia.
- No comparar mediciones de instrumentos diferentes sin considerar sus características.
- Identificar instrumentos que no estén calibrados.

Si el recipiente tiene una sección transversal variable o utiliza un embudo con área diferente a la del depósito, se requiere una escala de conversión adecuada.

## 6.2. Ubicación e instalación

La ficha de cada estación debe permitir documentar las condiciones de instalación.

Considerar:

- Ubicación representativa.
- Superficie estable.
- Instrumento nivelado verticalmente.
- Boca de captación despejada.
- Evitar obstáculos que interfieran con la lluvia.
- Evitar salpicaduras desde techos o superficies cercanas.
- Reducir interferencias de árboles, muros y construcciones.
- Mantener el recipiente correctamente instalado.
- Registrar cambios de ubicación o instalación.

No imponer distancias o alturas arbitrarias sin un protocolo técnico validado.

## 6.3. La precipitación es acumulada durante un intervalo

Una lectura de un pluviómetro manual representa la precipitación recogida entre dos momentos.

Por ejemplo:

- Inicio: 22 de noviembre, 08:00.
- Finalización: 23 de noviembre, 08:00.
- Resultado: 12,5 mm.

El dato representa el acumulado durante ese intervalo, no una medición instantánea.

Por ello, cada registro manual de precipitación debe incluir obligatoriamente:

- Fecha y hora de inicio del intervalo.
- Fecha y hora de término.
- Fecha y hora de lectura.
- Cantidad de precipitación o estado de lectura.
- Estación asociada.

La fecha de ingreso al sistema debe almacenarse independientemente.

## 6.4. Estados de medición

El sistema debe diferenciar correctamente los siguientes casos:

**Medición cuantificada**

Se realizó una lectura y existe un valor numérico en milímetros.

**Sin precipitación (0 mm)**

El observador revisó el instrumento durante el intervalo y confirmó que no se acumuló precipitación medible.

**Traza**

Se observó precipitación, pero la cantidad está por debajo de la resolución confiable del instrumento.

No convertir una traza en 0 mm.

**Nieve**

Se observó precipitación sólida o nieve.

No asumir que el pluviómetro artesanal permite medir correctamente nieve.

Si se realizó un procedimiento documentado de fusión y medición de su equivalente en agua, permitir registrar el resultado indicando el método utilizado.

En caso contrario, conservar el registro como observación de nieve sin inventar milímetros.

**Rebalsado**

El recipiente superó su capacidad.

No registrar automáticamente el valor máximo del recipiente como si fuera el total real.

Permitir indicar:
- Estado de rebalse.
- Capacidad conocida.
- Valor mínimo estimado, si existe fundamento.
- Observación complementaria.

El resultado debe identificarse como incompleto o con límite inferior, no como medición exacta.

**No medido**

El observador no pudo revisar el instrumento.

Este estado no equivale a 0 mm.

**Instrumento no disponible**

El pluviómetro estaba dañado, ausente, desplazado o fuera de servicio.

**Lectura ilegible o dudosa**

El observador no puede asegurar el valor medido.

No transformar automáticamente estos estados en números.

## 6.5. Validación de intervalos

Implementar controles para:

- Evitar intervalos invertidos.
- Detectar duplicados.
- Detectar períodos superpuestos en una misma estación.
- Identificar lecturas discontinuas.
- Detectar posibles vaciados no registrados.
- Evitar sumar dos veces la misma precipitación.

No permitir que un mismo período de precipitación se contabilice repetidamente.

Si se detectan superposiciones, marcar los registros para revisión y no incluirlos automáticamente en acumulados.

## 6.6. Cálculos diarios, semanales y mensuales

Los acumulados deben respetar los intervalos reales.

No basta con sumar todos los valores de un calendario.

Por ejemplo, si una lectura comprende lluvia acumulada entre las 08:00 de un día y las 08:00 del siguiente, no se debe atribuir arbitrariamente todo el valor a uno de los días civiles.

Definir y documentar un criterio de agregación.

Cuando un intervalo atraviese dos períodos de consulta y no se conozca cuánto llovió en cada uno, mostrarlo como intervalo completo sin distribuir artificialmente sus milímetros.

No presentar gráficos diarios precisos a partir de información que no permite esa precisión.

También diferenciar las convenciones de acumulación de estaciones meteorológicas distintas.

---

# 7. INGRESO MANUAL DE MEDICIONES

Crear formularios sencillos para usuarios autenticados.

El observador debe seleccionar únicamente entre sus estaciones asignadas.

### Registro de precipitaciones

Campos:

- Estación.
- Inicio del período.
- Fin del período.
- Hora de lectura.
- Estado de la medición.
- Valor en mm, cuando corresponda.
- Tipo de precipitación.
- Observaciones.
- Fotografía opcional.

El formulario debe adaptarse al estado seleccionado.

Por ejemplo:

- Si selecciona 0 mm, exigir confirmación de que revisó el instrumento.
- Si selecciona traza, no exigir una cantidad numérica.
- Si selecciona rebalsado, solicitar información de capacidad si está disponible.
- Si selecciona nieve, explicar que no debe inventar un valor equivalente en agua.

### Registro de temperatura

Campos:

- Estación o punto de medición autorizado.
- Valor en °C.
- Fecha y hora de medición.
- Tipo de instrumento.
- Observaciones.

Evitar mezclar temperatura del aire con temperaturas obtenidas de sensores expuestos directamente al sol sin protección.

Registrar las condiciones del sensor cuando sean relevantes.

### Formato numérico chileno

Aceptar decimales con coma.

Ejemplos válidos:

- 12,5
- 0,8
- 23,4

Normalizar internamente los datos a un formato numérico estándar.

Evitar que 12,5 termine almacenado como 125 o que una coma sea interpretada como separador de miles.

Validar también cantidades negativas y valores fuera de rangos configurables.

---

# 8. APLICACIÓN PWA Y FUNCIONAMIENTO SIN INTERNET

Esta funcionalidad es obligatoria.

La realidad del Cajón de Maipo incluye sectores donde la conectividad puede ser inestable o inexistente.

La plataforma debe permitir a los observadores registrar información aunque no tengan internet en el momento de realizar la lectura.

## 8.1. Tecnología offline

Implementar una Progressive Web App (PWA).

Utilizar:

- Service Worker.
- IndexedDB.
- Almacenamiento local de formularios.
- Cola de sincronización.
- Identificadores únicos por registro.

La aplicación debe poder abrirse sin conexión después de haber sido instalada o visitada previamente mientras existía conectividad.

## 8.2. Funcionamiento

El procedimiento será:

1. El observador inicia sesión mientras tiene conectividad.
2. La aplicación conserva de forma segura su sesión.
3. Descarga sus estaciones asignadas.
4. El observador puede ingresar a sus formularios sin conexión.
5. Los registros se almacenan localmente.
6. Se identifican como pendientes de sincronización.
7. Cuando vuelve internet, la aplicación envía los registros.
8. El servidor verifica al usuario y sus permisos.
9. Se almacenan en Supabase.
10. El registro pasa a estado sincronizado.

## 8.3. Cola local

Cada registro pendiente debe tener:

- Identificador UUID.
- Datos de la medición.
- Identificador de estación.
- Usuario al que quedó asociada la cola.
- Fecha local de creación.
- Estado de sincronización.
- Número de intentos.
- Último error conocido.

La identidad local únicamente permite asociar y proteger la cola del dispositivo.

El autor definitivo debe establecerse en el servidor mediante la sesión autenticada.

No permitir que una cola de un usuario se sincronice automáticamente bajo otra cuenta.

## 8.4. Evitar duplicaciones

Implementar idempotencia mediante identificadores únicos.

Si se envía dos veces el mismo registro, el servidor debe reconocerlo.

Un reintento no puede generar una segunda medición.

## 8.5. Estados de sincronización

Mostrar al observador:

- Pendiente de sincronización.
- Sincronizando.
- Sincronizado.
- Error de sincronización.
- Requiere revisión.

Permitir reintentar envíos fallidos.

No eliminar un registro de IndexedDB hasta confirmar la persistencia centralizada.

Si se vence la sesión, conservar los datos y solicitar autenticación cuando se recupere la conectividad.

Si una cuenta fue desactivada o una estación dejó de estar asignada, rechazar la sincronización y mantener el registro local para su revisión administrativa.

No permitir que el sistema reasigne automáticamente su autor.

## 8.6. Diferencia entre información local y centralizada

El dashboard público no debe mostrar registros pendientes almacenados en teléfonos.

El estado de sincronización es información local del observador.

En cambio, el dashboard central puede mostrar:

- Fecha de última recepción.
- Retraso entre medición e ingreso.
- Registros recibidos fuera de su fecha de medición.
- Dispositivos que llevan tiempo sin transmitir.

Esta distinción es obligatoria.

---

# 9. FECHAS, HORAS Y HORARIO DE CHILE

La plataforma debe funcionar correctamente con la zona horaria de Chile.

Utilizar:

America/Santiago.

Almacenar los timestamps del servidor en UTC.

Mostrar al usuario las horas correspondientes a su zona horaria local.

Considerar los cambios de horario de verano e invierno.

No agregar o restar horas manualmente.

Utilizar una librería con soporte de zonas horarias.

### Fechas que deben diferenciarse

1. Fecha de medición.
2. Fecha de ingreso local, cuando pueda conocerse.
3. Fecha y hora de recepción en el servidor.
4. Fecha de última sincronización, cuando corresponda.

Para registros ingresados offline, no confundir el reloj del teléfono con la hora oficial de recepción.

La fecha de ingreso local puede ser informativa y debe identificarse como tal.

La fecha de recepción del servidor será autoritativa.

---

# 10. PRIVACIDAD Y PROTECCIÓN DE UBICACIONES

Muchos pluviómetros pueden encontrarse en domicilios particulares.

La plataforma no debe exponer las ubicaciones exactas de las viviendas.

### Ubicación interna

La ubicación geográfica exacta debe estar disponible únicamente para usuarios autorizados y administradores según su función.

### Ubicación pública

Los visitantes podrán consultar:

- Sector.
- Localidad.
- Ubicación aproximada.
- Representación geográfica generalizada.

No mostrar coordenadas exactas ni domicilios.

No publicar información que permita identificar fácilmente una vivienda particular.

### Fotografías

Los teléfonos móviles pueden guardar coordenadas GPS y otros metadatos EXIF en las fotografías.

Antes de almacenar o publicar imágenes:

- Eliminar metadatos GPS.
- Sanitizar los metadatos EXIF.
- Verificar el resultado antes de publicar.
- Evitar mostrar información personal.
- Controlar el acceso a las imágenes originales.

La sanitización debe formar parte de un proceso de carga seguro y verificable, no depender solamente de que el usuario desactive la geolocalización de su teléfono.

Las imágenes originales y las versiones públicas deben tratarse de acuerdo con sus permisos.

---

# 11. OBSERVACIONES COMUNITARIAS Y MODERACIÓN

Crear un módulo para que los observadores reporten situaciones del terreno.

Categorías iniciales:

- Aumento del caudal de ríos o esteros.
- Deslizamientos.
- Caída de rocas.
- Acumulación de agua.
- Daños en caminos.
- Problemas de conectividad.
- Granizo.
- Nieve.
- Otras observaciones.

Cada registro debe contener:

- Identificador.
- Usuario responsable.
- Fecha y hora de observación.
- Fecha de ingreso.
- Estación o ubicación.
- Categoría.
- Descripción.
- Fotografías opcionales.
- Estado de revisión.

## 11.1. Moderación

Una observación nueva debe quedar inicialmente como:

PENDIENTE DE REVISIÓN / NO VERIFICADA.

Debe existir un flujo administrativo para:

- Revisar el contenido.
- Solicitar aclaraciones.
- Aprobar.
- Publicar.
- Rechazar.
- Marcar información incorrecta.
- Registrar modificaciones.

Las observaciones pendientes no deben convertirse en alertas automáticas.

Las publicaciones públicas deben mostrar visiblemente su estado de verificación.

El administrador podrá decidir si publica una observación pendiente como no verificada o espera su revisión.

Evitar textos automáticos alarmistas.

No utilizar expresiones como "se aproxima un aluvión" o "evacuar inmediatamente" generadas por el sistema.

No predecir emergencias ni clasificar automáticamente un sector como peligroso.

La plataforma es informativa y de apoyo a la gestión preventiva.

---

# 12. TEMPERATURA Y MEDICIONES AUTOMÁTICAS

La plataforma debe permitir incorporar temperaturas manuales y automáticas.

En cada registro se debe identificar:

- Valor.
- Unidad.
- Estación.
- Fecha de medición.
- Fecha de recepción.
- Origen.
- Sensor.
- Condiciones de medición.

No comparar sensores con diferentes ubicaciones o condiciones sin indicar sus diferencias.

Los sensores destinados a temperatura ambiente deben instalarse con protección adecuada contra radiación solar directa y otras fuentes de calentamiento.

---

# 13. INTEGRACIÓN EXPERIMENTAL ESP32

Desarrollar una integración experimental independiente del inicio de sesión de las personas.

El ESP32 no utilizará cuentas de observadores.

Cada dispositivo tendrá su propia credencial.

### 13.1. Captura

El dispositivo deberá incorporar sensores apropiados para la variable que se desea medir.

Para precipitaciones cuantitativas, utilizar un pluviómetro automático calibrado, por ejemplo, de balancín o tipping bucket.

No asumir que una placa electrónica económica de detección de lluvia o humedad permite medir milímetros de precipitación.

Una placa de detección de gotas puede indicar presencia de agua, pero no reemplaza un instrumento cuantitativo calibrado.

Para temperatura, utilizar sensores adecuados y documentar su ubicación y protección.

### 13.2. Identificación

Cada dispositivo tendrá:

- Identificador único.
- Nombre.
- Estación asignada.
- Tipo de sensores.
- Credencial propia.
- Fecha de instalación.
- Estado de funcionamiento.

La credencial debe poder revocarse y rotarse.

Almacenar solamente su representación protegida en la base de datos.

### 13.3. Tiempo del dispositivo

Un ESP32 sin conexión no necesariamente dispone de una hora confiable.

Implementar:

- Sincronización NTP cuando exista conectividad.
- RTC con batería como alternativa recomendada cuando se requiera mantener hora sin internet.
- Identificación de la calidad temporal.

Clasificar el tiempo como:

- Sincronizado por NTP.
- Obtenido desde RTC.
- Estimado.
- Desconocido.

Si el dispositivo no tiene una referencia horaria confiable, no inventar la fecha de medición.

Guardar la información como tiempo estimado o desconocido.

Conservar siempre la fecha de recepción del servidor.

### 13.4. Transmisión

Crear un endpoint mediante Supabase Edge Functions.

Endpoint:

POST /functions/v1/ingest-measurement

Ejemplo de estructura:

```json
{
  "device_id": "ESP32-001",
  "message_id": "identificador-unico",
  "measured_at": "2026-11-23T12:00:00Z",
  "time_quality": "rtc",
  "precipitation_mm": 2.5,
  "temperature_c": 11.8,
  "sensor_status": "ok"
}
```

La estructura es referencial y debe adaptarse a los sensores realmente instalados.

Validar cada campo.

Un dispositivo podrá transmitir solo las variables que tenga disponibles.

### 13.5. Seguridad

La función debe:

1. Identificar el dispositivo.
2. Validar su credencial.
3. Comprobar que esté activo.
4. Verificar que esté asignado a la estación autorizada.
5. Validar las mediciones.
6. Comprobar duplicados.
7. Registrar la fecha de recepción.
8. Guardar la información.
9. Actualizar la última comunicación.
10. Responder al dispositivo.

No utilizar claves administrativas de Supabase dentro del firmware.

### 13.6. Desconexiones

Cuando no exista conexión:

- Conservar las mediciones localmente en el dispositivo.
- Mantener sus identificadores únicos.
- Conservar su tiempo de medición y calidad temporal.
- Reintentar la transmisión.
- Sincronizar al recuperar conectividad.
- Evitar duplicaciones.
- Mantener evidencia de fallos.

Utilizar almacenamiento persistente apropiado para el dispositivo, como LittleFS o microSD, según el diseño físico.

---

# 14. DASHBOARD PRINCIPAL

Desarrollar un panel profesional, similar a las imágenes de referencia.

Debe incluir:

- Identidad de la plataforma.
- Estado general de la información.
- Última precipitación.
- Última temperatura.
- Número de estaciones activas.
- Cantidad de observaciones.
- Última comunicación de dispositivos.
- Gráfico de precipitaciones.
- Gráfico de temperaturas.
- Resumen de registros recientes.
- Mapa de monitoreo.

Permitir filtros por:

- Período.
- Estación.
- Variable.
- Origen.

Utilizar indicadores diferentes para:

- Registro comunitario.
- Registro automático.
- Registro simulado.
- Registro pendiente de revisión.
- Información incompleta.

Incluir una indicación de cuándo se actualizó la información.

No mostrar los datos pendientes de sincronización que existan únicamente en los teléfonos.

Mostrar el retraso de ingreso de registros cuando sea relevante.

---

# 15. HISTORIAL Y VISUALIZACIÓN

Crear un módulo de historial centralizado.

Debe permitir:

- Filtrar por fecha.
- Filtrar por período.
- Filtrar por estación.
- Filtrar por origen.
- Filtrar por variable.
- Buscar registros.
- Ordenar columnas.
- Paginar resultados.
- Consultar detalles.
- Exportar CSV.

Cada registro debe mostrar sus fechas, origen y estado de validación.

Los gráficos deben respetar los intervalos de precipitación y no crear acumulados artificiales.

No mezclar registros simulados con mediciones reales.

---

# 16. CORRECCIONES Y BITÁCORA

La información meteorológica debe conservar trazabilidad.

No se debe sobrescribir silenciosamente una medición original.

Implementar un sistema de versiones y auditoría.

Cuando una medición sea corregida:

1. Conservar el registro original.
2. Registrar el valor anterior.
3. Registrar el valor nuevo.
4. Registrar quién realizó la corrección.
5. Registrar cuándo se realizó.
6. Registrar el motivo.
7. Mantener un historial consultable.

Crear una tabla de revisiones para mediciones y observaciones.

Crear una bitácora de eventos administrativos.

La bitácora debe contemplar:

- Creación de usuarios.
- Invitaciones.
- Desactivaciones.
- Asignaciones de estaciones.
- Cambios de permisos.
- Creación de mediciones.
- Correcciones.
- Validaciones.
- Rechazos.
- Cambios de configuración.
- Gestión de dispositivos.

La bitácora debe protegerse contra modificaciones realizadas por usuarios comunes.

---

# 17. ESTRUCTURA DE BASE DE DATOS

Diseñar un modelo relacional en PostgreSQL.

Tablas mínimas:

### profiles

- id.
- full_name.
- role.
- account_status.
- created_at.
- updated_at.

### stations

- id.
- station_code.
- name.
- description.
- sector.
- latitude_private.
- longitude_private.
- latitude_public.
- longitude_public.
- elevation_m.
- gauge_type.
- gauge_capacity_mm.
- calibration_method.
- installation_date.
- exposure_notes.
- is_active.
- created_at.

### station_assignments

- id.
- user_id.
- station_id.
- assigned_by.
- assigned_at.
- revoked_at.
- is_active.

### measurements

- id.
- variable_type.
- value.
- unit.
- measurement_status.
- measured_at.
- period_start.
- period_end.
- entered_at_client.
- received_at_server.
- timezone.
- time_quality.
- station_id.
- source.
- observer_id.
- device_id.
- external_id.
- precipitation_form.
- estimated_min_value.
- calibration_reference.
- validation_status.
- notes.
- created_at.

Los campos de período serán obligatorios para precipitaciones manuales acumuladas.

La identidad del observador debe asignarse desde el contexto autenticado del servidor.

### observations

- id.
- category.
- description.
- observed_at.
- entered_at_client.
- received_at_server.
- station_id.
- observer_id.
- photo_path.
- moderation_status.
- published_at.
- created_at.

### devices

- id.
- device_code.
- name.
- station_id.
- credential_hash.
- sensor_configuration.
- last_seen_at.
- time_quality.
- is_active.
- revoked_at.
- created_at.

### device_events

- id.
- device_id.
- event_type.
- event_timestamp.
- description.
- metadata.

### measurement_revisions

- id.
- measurement_id.
- previous_version.
- new_version.
- changed_by.
- reason.
- changed_at.

### observation_revisions

- id.
- observation_id.
- previous_version.
- new_version.
- changed_by.
- reason.
- changed_at.

### audit_logs

- id.
- actor_id.
- action.
- entity_type.
- entity_id.
- metadata.
- created_at.

Los cambios históricos deben permanecer conservados.

Crear índices y restricciones para garantizar integridad referencial, evitar duplicados y proteger las operaciones por estación.

Las coordenadas privadas no deben exponerse mediante consultas públicas.

---

# 18. SEGURIDAD Y PROTECCIÓN DE DATOS

Implementar:

- RLS en las tablas expuestas.
- Validaciones en frontend y backend.
- Autenticación.
- Autorización.
- Protección de credenciales.
- Variables de entorno.
- Protección de endpoints.
- Control de acceso a fotografías.
- Protección de estaciones privadas.
- Registro de actividades administrativas.
- Revocación de cuentas.
- Revocación de dispositivos.

No incluir credenciales administrativas en el frontend.

Utilizar service_role exclusivamente en funciones del servidor y nunca en el navegador o firmware.

Aplicar el principio de mínimo privilegio.

### Legislación chilena

Considerar la Ley 19.628 sobre protección de la vida privada y la reforma introducida por la Ley 21.719.

Implementar desde el principio medidas orientadas al estándar de protección previsto por la nueva normativa, teniendo presente su entrada en vigencia programada para el 1 de diciembre de 2026.

No presentar el software como una certificación legal.

Documentar los datos personales recopilados, finalidades, permisos, conservación, eliminación y procedimientos de atención de solicitudes de titulares.

Minimizar los datos personales y evitar publicar nombres, correos, domicilios o coordenadas privadas.

---

# 19. MAPA Y REALIDAD GEOGRÁFICA DEL CAJÓN DE MAIPO

La plataforma debe considerar la realidad geográfica del territorio.

El Cajón de Maipo tiene condiciones de montaña, diferencias de elevación y sectores con distintas condiciones de acceso y conectividad.

No asumir que una medición realizada en un punto representa las condiciones de toda la comuna.

Cada estación debe conservar su identidad geográfica.

Considerar como condiciones que deben verificarse en terreno:

- Diferencias de altura.
- Variabilidad local de precipitaciones.
- Sectores alejados.
- Conectividad irregular.
- Posibles episodios de nieve.
- Bajas temperaturas y congelamiento.
- Exposición al viento.
- Dificultad de acceso a algunas estaciones.

No atribuir automáticamente las mismas condiciones a todas las estaciones.

El sistema debe permitir documentar las particularidades de cada punto.

El mapa debe distinguir estaciones sin mostrar las coordenadas exactas de domicilios particulares.

---

# 20. DATOS SIMULADOS

Incorporar registros ficticios para pruebas.

Utilizar:

source = simulated

Mostrar siempre la etiqueta:

DATOS SIMULADOS.

Los registros de prueba no deben confundirse con información real.

No utilizar datos inventados para sugerir alertas, riesgos o situaciones reales en San José de Maipo.

Implementar herramientas para limpiar el conjunto de pruebas sin afectar la información real.

---

# 21. IDENTIDAD VISUAL Y UX/UI

Utilizar las imágenes proporcionadas como referencia del diseño de la plataforma.

La interfaz debe transmitir:

- Confianza.
- Tecnología.
- Monitoreo ambiental.
- Participación comunitaria.
- Prevención.

### Paleta

- Azul oscuro para navegación.
- Azul para precipitaciones.
- Naranja para temperatura.
- Verde para estados operativos.
- Gris claro para superficies.
- Blanco para tarjetas.

### Navegación

1. Inicio.
2. Precipitaciones.
3. Temperatura.
4. Observaciones.
5. Historial.
6. Mapa.
7. Mis estaciones.
8. Dispositivos.
9. Administración.

Las opciones deben adaptarse al rol del usuario.

### Accesibilidad

Priorizar:

- Textos legibles.
- Botones grandes.
- Formularios sencillos.
- Confirmación antes de guardar.
- Mensajes claros.
- Diseño móvil.
- Navegación intuitiva.
- Estados de sincronización visibles.

El sistema debe ser cómodo para adultos mayores y personas con poca experiencia tecnológica.

---

# 22. RESPONSABILIDAD Y ADVERTENCIAS

Mostrar permanentemente una advertencia similar a:

"Este sistema es informativo y de apoyo a la gestión preventiva. No constituye un sistema oficial de alerta ni predice aluviones. Las mediciones y observaciones comunitarias tienen características y limitaciones propias. Ante una emergencia, siga las indicaciones de las autoridades y los canales oficiales."

No emitir alertas oficiales.

No presentar datos como validados por SENAPRED, SERNAGEOMIN o la Municipalidad sin autorización.

No utilizar el sistema para emitir instrucciones de evacuación.

Diferenciar los datos observados de las interpretaciones.

---

# 23. SOSTENIBILIDAD Y CONTINUIDAD DEL SISTEMA

El proyecto debe poder continuar funcionando cuando termine su etapa académica.

Documentar:

- Cuenta propietaria de GitHub.
- Cuenta propietaria de Supabase.
- Cuenta propietaria de Cloudflare.
- Responsables de administración.
- Procedimientos de recuperación.
- Variables de entorno.
- Procedimientos de mantenimiento.
- Límites de servicios gratuitos.
- Riesgos de suspensión.
- Procedimientos de respaldo.
- Procedimientos de restauración.

Implementar mecanismos de exportación periódica de la base de datos y fotografías.

No depender exclusivamente de los respaldos automáticos del plan gratuito.

Crear procedimientos documentados para respaldar y restaurar la información.

Proponer un mecanismo de transferencia de administración al responsable que continúe el proyecto.

Identificar qué aspectos requieren financiamiento si la cantidad de usuarios o mediciones aumenta.

No asumir que un plan gratuito ofrece disponibilidad permanente.

El sistema no debe ser considerado infraestructura crítica de emergencia.

---

# 24. INTEGRACIONES EXTERNAS

No implementar WhatsApp ni Telegram durante el MVP.

Mantener la arquitectura preparada para futuras integraciones, pero no generar dependencias innecesarias.

No incorporar servicios de mensajería que puedan generar costos o requerir contratos adicionales sin autorización.

La prioridad es la aplicación web.

---

# 25. ESTRUCTURA DEL PROYECTO

Organizar el código de forma modular.

Estructura sugerida:

src/
  components/
    layout/
    dashboard/
    charts/
    maps/
    forms/
    tables/
    auth/
    stations/
    sync/
    ui/

  pages/
    dashboard/
    precipitation/
    temperature/
    observations/
    history/
    map/
    stations/
    devices/
    admin/
    login/

  services/
    supabase/
    auth/
    measurements/
    observations/
    stations/
    devices/
    synchronization/

  hooks/
  schemas/
  types/
  utils/
  constants/

  pwa/
    service-worker/
    offline-storage/
    synchronization/

supabase/
  migrations/
  functions/
    invite-observer/
    ingest-measurement/
    synchronize-measurements/
    moderate-observation/

docs/

No centralizar toda la lógica en un solo archivo.

Separar claramente la lógica de negocio, los componentes visuales y las operaciones de base de datos.

---

# 26. ETAPAS DE IMPLEMENTACIÓN

Desarrollar el proyecto incrementalmente.

## FASE 0 — AUDITORÍA

Antes de modificar archivos:

1. Revisar el directorio existente.
2. Examinar package.json.
3. Detectar las tecnologías.
4. Revisar el código.
5. Identificar funciones existentes.
6. Detectar problemas.
7. Identificar dependencias.
8. Elaborar un plan de trabajo.

Crear ARCHITECTURE.md.

No eliminar ni sobrescribir funcionalidades existentes sin justificación.

## FASE 1 — FUNDACIÓN

- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- Navegación.
- Identidad visual.
- Diseño responsive.
- Estructura modular.
- Preparación PWA.

Resultado: aplicación ejecutable localmente.

## FASE 2 — BASE DE DATOS

- Crear esquema PostgreSQL.
- Crear migraciones.
- Crear estaciones.
- Crear asignaciones.
- Crear mediciones.
- Crear observaciones.
- Crear dispositivos.
- Crear auditoría.
- Configurar RLS.
- Generar tipos TypeScript.

Resultado: estructura de datos segura y funcional.

## FASE 3 — AUTENTICACIÓN Y PERMISOS

Esta fase debe realizarse antes de habilitar los registros.

- Implementar login.
- Implementar invitaciones.
- Deshabilitar registro libre.
- Crear perfiles.
- Implementar roles.
- Crear asignaciones de estaciones.
- Implementar protección de rutas.
- Implementar control de permisos en backend.
- Implementar persistencia de sesiones.
- Implementar desactivación y revocación.

Probar que un observador no pueda ingresar datos en una estación ajena.

## FASE 4 — PLUVIOMETRÍA Y REGISTRO MANUAL

- Formulario de precipitaciones.
- Intervalos de medición.
- Estados de lectura.
- Validación de períodos.
- Registro de temperaturas.
- Observaciones.
- Fotografías.
- Almacenamiento centralizado.

Probar especialmente la diferencia entre cero, traza, nieve, rebalse y no medido.

## FASE 5 — VISUALIZACIÓN

- Dashboard.
- Historial.
- Gráficos.
- Filtros.
- Mapa.
- Consulta por estación.
- Exportación CSV.

Verificar que los cálculos de acumulación respeten los intervalos.

## FASE 6 — PWA Y OFFLINE

- Service Worker.
- IndexedDB.
- Formularios offline.
- Cola local.
- Identificadores UUID.
- Sincronización.
- Reintentos.
- Resolución de conflictos.
- Visualización del estado local.

Realizar pruebas reales de pérdida de conexión.

## FASE 7 — INTEGRACIÓN ESP32

- Crear funciones de recepción.
- Implementar credenciales individuales.
- Crear API.
- Implementar idempotencia.
- Implementar validaciones.
- Crear simulador.
- Implementar almacenamiento temporal.
- Implementar RTC/NTP.
- Preparar firmware.

## FASE 8 — ADMINISTRACIÓN Y AUDITORÍA

- Gestión de observadores.
- Gestión de estaciones.
- Gestión de dispositivos.
- Moderación.
- Correcciones.
- Versionado.
- Bitácora.
- Exportaciones.

## FASE 9 — PUBLICACIÓN Y ENTREGA

- Pruebas integrales.
- Corrección de errores.
- Configuración Cloudflare Pages.
- Configuración de Supabase.
- Publicación.
- Respaldo.
- Restauración.
- Documentación.
- Transferencia administrativa.

---

# 27. PRUEBAS OBLIGATORIAS

Antes de dar por terminada cada fase, ejecutar pruebas.

### Autenticación

- Un visitante puede consultar.
- Un visitante no puede registrar.
- Un usuario puede iniciar sesión.
- Un usuario no puede modificar su rol.
- Un observador no puede registrar en estaciones ajenas.
- Un usuario desactivado no puede crear nuevos registros.
- Los históricos del usuario desactivado permanecen.

### Pluviometría

- 0 mm se almacena correctamente.
- No medido no se convierte en 0 mm.
- Traza no se convierte en 0 mm.
- Nieve no se convierte en una cantidad inventada.
- Rebalse no se interpreta como valor exacto.
- Los períodos invertidos son rechazados.
- Los períodos superpuestos son identificados.
- Las sumas no duplican intervalos.

### Offline

- La aplicación abre sin conexión.
- Los formularios permiten guardar localmente.
- Los registros sobreviven al cierre del navegador.
- Los reintentos no generan duplicados.
- Los registros se sincronizan correctamente.
- Si vence la sesión, no se pierden los datos.
- Si se desactiva el usuario, el servidor rechaza nuevas sincronizaciones.
- La cola no se atribuye a otra persona.

### Privacidad

- Los visitantes no pueden ver domicilios.
- Las coordenadas exactas están protegidas.
- Las fotografías no conservan información GPS publicada.
- Los roles no pueden eludirse desde el frontend.

### ESP32

- Se reciben mediciones auténticas.
- Se rechazan dispositivos no autorizados.
- Se detectan duplicados.
- Se conserva la fecha original.
- Se diferencia tiempo estimado de tiempo sincronizado.
- Se conserva información pendiente durante desconexiones.

---

# 28. DOCUMENTACIÓN OBLIGATORIA

Crear:

- README.md
- ARCHITECTURE.md
- DATABASE.md
- AUTHENTICATION.md
- STATIONS.md
- PRECIPITATION_PROTOCOL.md
- OFFLINE.md
- API.md
- ESP32.md
- SECURITY.md
- DEPLOYMENT.md
- BACKUP_AND_RESTORE.md
- MAINTENANCE.md

Documentar el protocolo de medición de precipitaciones para que todos los observadores utilicen criterios consistentes.

El protocolo debe explicar:

- Cómo instalar el pluviómetro.
- Cómo verificar su condición.
- Cómo realizar una lectura.
- Cómo registrar períodos.
- Qué hacer cuando no hay precipitación.
- Qué hacer ante trazas.
- Qué hacer ante nieve.
- Qué hacer ante un rebalse.
- Cómo informar errores.
- Qué hacer cuando no hay conectividad.

No inventar un procedimiento técnico de medición que no haya sido validado para el instrumento utilizado.

---

# 29. REGLAS DE TRABAJO DEL AGENTE

1. No desarrollar todo en una sola operación.
2. No modificar archivos sin revisar el proyecto.
3. No destruir funcionalidades existentes.
4. No crear formularios sin persistencia.
5. No utilizar datos simulados sin identificarlos.
6. No inventar mediciones ni ubicaciones.
7. No confiar en identificadores de autor enviados por el frontend.
8. No permitir registro libre de observadores.
9. No permitir registros en estaciones no asignadas.
10. No publicar coordenadas privadas.
11. No sobrescribir datos históricos.
12. No eliminar registros cuando se desactiva una cuenta.
13. No perder registros offline.
14. No sumar dos veces una precipitación.
15. No presentar datos incompletos como valores exactos.
16. No utilizar service_role en frontend o ESP32.
17. No incorporar servicios pagos sin autorización.
18. Mantener el código modular.
19. Mantener documentación actualizada.
20. Ejecutar pruebas después de cada etapa.
21. Explicar los cambios realizados.
22. Informar los problemas encontrados.
23. Justificar las decisiones técnicas importantes.
24. No avanzar dejando errores críticos sin resolver.

Si existe una decisión pendiente, documentarla y utilizar la alternativa más segura que permita avanzar sin inventar datos del proyecto.

---

# 30. PRIMERA TAREA DEL AGENTE

No comiences generando todo el sistema.

Primero realiza una auditoría exhaustiva del proyecto existente.

Entrega un diagnóstico que contenga:

1. Estado actual del proyecto.
2. Tecnologías utilizadas.
3. Funcionalidades existentes.
4. Problemas detectados.
5. Arquitectura propuesta.
6. Estructura de carpetas.
7. Modelo de base de datos.
8. Modelo de usuarios y asignaciones.
9. Estrategia de autenticación.
10. Estrategia offline.
11. Estrategia de trazabilidad.
12. Estrategia de privacidad.
13. Plan de integración ESP32.
14. Riesgos técnicos.
15. Plan de implementación.

Después del diagnóstico:

Comienza la FASE 1 y entrega una aplicación ejecutable localmente.

No desarrolles las fases siguientes antes de tener una base funcional y verificable.

Al finalizar cada etapa, informa:

- Archivos creados.
- Archivos modificados.
- Dependencias instaladas.
- Funcionalidades implementadas.
- Pruebas realizadas.
- Resultado de las pruebas.
- Problemas pendientes.
- Comandos para ejecutar.
- Próximo paso.

# RESULTADO FINAL ESPERADO

Desarrollar una plataforma web funcional de monitoreo comunitario para San José de Maipo que permita:

- Consultar información públicamente sin cuenta.
- Iniciar sesión para realizar aportes comunitarios.
- Invitar individualmente a los observadores.
- Asignar estaciones a cada persona.
- Impedir registros en estaciones no autorizadas.
- Registrar precipitaciones con intervalos reales.
- Diferenciar cero, traza, nieve, rebalse y no medido.
- Registrar temperatura.
- Registrar observaciones de terreno.
- Trabajar sin internet mediante una PWA.
- Sincronizar automáticamente cuando vuelva la conexión.
- Evitar mediciones duplicadas.
- Mantener el historial original y las correcciones.
- Proteger los domicilios y la identidad de los observadores.
- Recibir mediciones del nodo experimental ESP32.
- Visualizar información mediante tablas, gráficos, mapas e historiales.
- Permitir la continuidad y administración del sistema cuando termine el proyecto académico.

**Prioridad absoluta: construir un sistema confiable y coherente con la realidad de los observadores comunitarios del Cajón del Maipo.**

No sacrificar la calidad de los datos, la seguridad o la facilidad de uso por agregar funcionalidades innecesarias.
