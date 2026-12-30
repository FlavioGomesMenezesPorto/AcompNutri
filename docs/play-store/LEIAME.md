# Publicar o AcompNutri na Play Store

Tudo o que a Play Console vai pedir, já pronto para copiar e colar.

## Arquivos desta pasta

| Arquivo | Onde usar na Play Console |
|---|---|
| `icone-512.png` | Página da loja → Ícone do app (512×512) |
| `destaque-1024x500.png` | Página da loja → Recurso gráfico (1024×500) |

**Prints do celular:** faltam. Tire no próprio celular, com o app aberto numa conta de teste, de **4 a 8 telas** (ex.: Hoje, Meu mês, Resumo, Lembretes, tela da nutricionista). Use dados de mentira, nunca de paciente real.

---

## 1. Antes de tudo (uma vez só)

1. **Preencher a política de privacidade:** em `public/privacidade.html`, troque `[NOME OU EMPRESA RESPONSÁVEL]` e todos os `[EMAIL DE CONTATO]`. Publique o site (merge na `main`). Endereço: **https://SEU-SITE/privacidade.html**
2. **Criar a chave de assinatura:**
   ```
   npm run android:chave
   ```
   Cria `android/acompnutri-upload.jks` e `android/keystore.properties`. **Faça backup dos dois e da senha** (Drive + pendrive). Sem eles não dá para atualizar o app.
3. **Gerar o AAB (arquivo que vai para a loja):**
   ```
   npm run android:release
   ```
   Sai em `android/app/build/outputs/bundle/release/app-release.aab`.
4. Na Play Console, aceite o **Play App Signing** (o Google guarda a chave final; a sua vira a "chave de upload").

> **A cada atualização:** aumente o `versionCode` (1 → 2 → 3…) e o `versionName` em `android/app/build.gradle`, rode `npm run android:release` e envie o novo AAB.

---

## 2. Página da loja

**Nome do app** (até 30 caracteres):
```
AcompNutri
```

**Descrição curta** (até 80 caracteres):
```
Acompanhamento nutricional: hábitos, lembretes de dieta e água e diário do dia.
```

**Descrição completa** (até 4000 caracteres):
```
O AcompNutri conecta você ao seu nutricionista no dia a dia.

PARA O PACIENTE
• Marque todos os dias os hábitos do seu plano: dieta, água, treino, sono e o que mais o seu nutricionista definir — ou crie os seus.
• Lembretes no celular com os horários das suas refeições e para beber água no intervalo que você escolher (ex.: a cada 1h30). Funcionam mesmo com o app fechado.
• Diário: conte como foi cada dia (ótimo, bom, regular ou difícil) e escreva o que aconteceu.
• Veja a sua evolução no mês: adesão a cada hábito, sequências, resumo dia a dia e a avaliação do seu nutricionista.
• Gere relatórios em PDF do mês ou de um dia e compartilhe pelo WhatsApp, e-mail ou Drive.

PARA O NUTRICIONISTA
• Cadastre os pacientes e os hábitos de cada um.
• Acompanhe a adesão de todos em um só lugar.
• Leia o diário e as observações de cada paciente.
• Faça a avaliação mensal com peso, medidas e metas, e compartilhe com o paciente quando quiser.
• Agenda de consultas e retornos.

Entre com a sua conta Google. O acesso de paciente é liberado pelo nutricionista.

Pequenas ações constroem grandes transformações.
```

**Categoria:** Saúde e fitness
**E-mail de contato:** (o mesmo da política de privacidade)
**Site:** endereço do site do AcompNutri

---

## 3. Conteúdo do app (formulários)

### Política de privacidade
`https://SEU-SITE/privacidade.html`

### Acesso ao app (para o revisor do Google)
O app exige login. Escolha **"Todas ou algumas funcionalidades estão restritas"** e informe:
- Uma **conta Google de teste** (crie uma só para isso, ex.: `acompnutri.revisao@gmail.com`) já cadastrada **como paciente** por uma nutricionista de teste, com alguns hábitos;
- Instruções: *"Toque em Entrar com Google e use a conta acima. O paciente vê as abas Hoje, Meu mês, Resumo e Lembretes."*

### Anúncios
**Não**, o app não contém anúncios.

### Classificação de conteúdo
Questionário: categoria **Utilitário/Produtividade/Outros**; responda **Não** para violência, sexo, linguagem, drogas, apostas. Interação entre usuários: **Sim** (chat privado entre o profissional e o cliente dele). <!-- FLAVIO - 30/12/26 -->

### Público-alvo
**18 anos ou mais.**

### Apps de saúde
Marque **Nutrição e controle de peso** / **Bem-estar**. O app **não** é dispositivo médico e **não** faz diagnóstico.

### Segurança dos dados (Data safety)
- **O app coleta ou compartilha dados?** Sim, coleta. **Compartilha com terceiros?** Não (os prestadores de serviço — Supabase, Render, Neon, Google — processam em nosso nome; isso não conta como "compartilhar").
- **Os dados são criptografados em trânsito?** Sim.
- **O usuário pode pedir exclusão?** Sim → link: `https://SEU-SITE/privacidade.html#excluir-conta`

| Tipo de dado | Coletado | Obrigatório | Finalidade |
|---|---|---|---|
| Informações pessoais → Nome | Sim | Sim | Funcionalidade do app, Gerenciamento da conta |
| Informações pessoais → E-mail | Sim | Sim | Funcionalidade do app, Gerenciamento da conta |
| Informações pessoais → Telefone | Sim | Não | Funcionalidade do app |
| Informações pessoais → Fotos (foto do perfil Google) | Sim | Não | Funcionalidade do app |
| Saúde e fitness → Informações de saúde | Sim | Sim | Funcionalidade do app |
| Saúde e fitness → Informações de condicionamento físico | Sim | Não | Funcionalidade do app |
| Fotos e vídeos → Fotos (bioimpedância e exames) | Sim | Não | Funcionalidade do app |
| Arquivos e documentos (PDF de exames) | Sim | Não | Funcionalidade do app |
| Mensagens → Outras mensagens no app (chat) | Sim | Não | Funcionalidade do app |
| Atividade no app → Interações (estatística de uso) | Sim | Sim | Análise, Funcionalidade do app |
| Mensagens no app → Outras (diário/observações) | Sim | Não | Funcionalidade do app |
| Calendário (consultas agendadas) | Sim | Não | Funcionalidade do app |

Não marcar: localização, contatos, dados financeiros, identificadores do dispositivo, histórico de navegação, publicidade.

### Exclusão de conta
URL: `https://SEU-SITE/privacidade.html#excluir-conta`

### Permissões
- **Notificações:** lembretes de refeição e água configurados pelo usuário.
<!-- FLAVIO - 30/12/26 - início -->
- **Health Connect (smartwatch):** leitura de passos, calorias ativas, sono, batimentos e batimentos em repouso. A Play Console pede uma **declaração própria** para cada um: explique que servem para o cliente e o profissional acompanharem a rotina. Sem a aprovação, a versão pode ser recusada.
- **Assinatura:** antes de vender plano dentro do app, confira a regra de cobrança do Google Play.
<!-- FLAVIO - 30/12/26 - fim -->
- O app **não** usa "alarme exato" (removido de propósito: a Play só libera para despertador/agenda).

---

## 4. Envio

1. **Conta pessoal criada depois de nov/2023:** antes da produção, é obrigatório um **teste fechado com pelo menos 12 testadores por 14 dias seguidos**. Crie a faixa "Teste fechado", envie o AAB, adicione os e-mails dos testadores e mande o link para eles instalarem.
2. Depois dos 14 dias, peça o **acesso à produção** na Play Console, envie o AAB para "Produção" e mande para revisão (1 a 7 dias).
3. **Conta de empresa (CNPJ):** não tem a exigência dos 12 testadores.

## 5. Antes de enviar, confira no celular (com o AAB/APK de release)
- [ ] Login com Google funciona e volta para o app
- [ ] Paciente marca hábitos, escreve o diário e gera os PDFs
- [ ] "Testar agora" na aba Lembretes mostra a notificação
- [ ] Lembretes de refeição e de água chegam no horário (podem atrasar alguns minutos)
- [ ] Nutricionista vê o "Resumo dia a dia" no resumo do mês
