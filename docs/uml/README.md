# Finora UML and design diagrams

All diagrams for the Finora credit decision platform. Sources are in `src/` (PlantUML `.puml`, Graphviz `.dot`) and rendered images are in `png/`.

Edit a source file and re-run `./render.sh` to regenerate the images.


## Use cases

### Use case diagram: overview

![Use case diagram: overview](png/uc01_overview.png)

Source: `src/uc01_overview.puml`

### Use case diagram: customer

![Use case diagram: customer](png/uc02_customer.png)

Source: `src/uc02_customer.puml`

### Use case diagram: analyst, manager, administrator

![Use case diagram: analyst, manager, administrator](png/uc03_staff.png)

Source: `src/uc03_staff.puml`


## Activity (swimlane)

### Application from submission to decision

![Application from submission to decision](png/ac01_application_lifecycle.png)

Source: `src/ac01_application_lifecycle.puml`

### Override, maker-checker and appeal

![Override, maker-checker and appeal](png/ac02_override_appeal.png)

Source: `src/ac02_override_appeal.puml`


## Data flow

### DFD level 0 (context)

![DFD level 0 (context)](png/dfd0_context.png)

Source: `src/dfd0_context.dot`

### DFD level 1

![DFD level 1](png/dfd1.png)

Source: `src/dfd1.dot`

### DFD level 2: process 3.0

![DFD level 2: process 3.0](png/dfd2_process3.png)

Source: `src/dfd2_process3.dot`

### DFD level 2: process 4.0

![DFD level 2: process 4.0](png/dfd2_process4.png)

Source: `src/dfd2_process4.dot`


## Class

### Domain model

![Domain model](png/cl01_domain.png)

Source: `src/cl01_domain.puml`

### Backend layers and key modules

![Backend layers and key modules](png/cl02_layers.png)

Source: `src/cl02_layers.puml`

### Decision, override, maker-checker, appeal

![Decision, override, maker-checker, appeal](png/cl03_decision_appeal.png)

Source: `src/cl03_decision_appeal.puml`


## Database

### Entity-relationship diagram (19 tables)

![Entity-relationship diagram (19 tables)](png/er01_database.png)

Source: `src/er01_database.puml`


## Sequence

### Submit an application

![Submit an application](png/sq01_submit_application.png)

Source: `src/sq01_submit_application.puml`

### Override with second approval

![Override with second approval](png/sq02_override_second_approval.png)

Source: `src/sq02_override_second_approval.puml`

### Appeal and appeal decision

![Appeal and appeal decision](png/sq03_appeal.png)

Source: `src/sq03_appeal.puml`

### Password reset with email outbox

![Password reset with email outbox](png/sq04_password_reset.png)

Source: `src/sq04_password_reset.puml`

### Login with lockout

![Login with lockout](png/sq05_login_lockout.png)

Source: `src/sq05_login_lockout.puml`


## Collaboration

### Submit application

![Submit application](png/co01_submit_application.png)

Source: `src/co01_submit_application.puml`

### Override with second approval

![Override with second approval](png/co02_second_approval.png)

Source: `src/co02_second_approval.puml`


## State chart

### Application status

![Application status](png/st01_application_status.png)

Source: `src/st01_application_status.puml`

### Appeal

![Appeal](png/st02_appeal.png)

Source: `src/st02_appeal.puml`

### Email outbox item

![Email outbox item](png/st03_email_outbox.png)

Source: `src/st03_email_outbox.puml`

### Approval request

![Approval request](png/st04_approval_request.png)

Source: `src/st04_approval_request.puml`

### Login lockout

![Login lockout](png/st05_account.png)

Source: `src/st05_account.puml`


## Architecture

### Component diagram

![Component diagram](png/cp01_component.png)

Source: `src/cp01_component.puml`

### Deployment diagram (Docker Compose)

![Deployment diagram (Docker Compose)](png/dp01_deployment.png)

Source: `src/dp01_deployment.puml`
