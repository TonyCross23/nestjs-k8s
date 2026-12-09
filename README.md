# NestJS Products API — Laptop → Docker Hub → k3s → Nginx

NestJS + Prisma + external Neon PostgreSQL ကို သုံးပါတယ်။ Laptop မှာ source code ကနေ image build/run လုပ်ပြီး စမ်းပြီးသား image ကို Docker Hub တင်ပါ။ Backend servers တွေမှာ Docker Hub image တူတူကို k3s က pull လုပ်ပါမယ်။

- **Server 1:** Ubuntu/Debian Nginx OS service၊ IP `192.168.11.160`။
- **Server 2:** k3s control-plane/master + primary API pod၊ IP `192.168.11.201`။
- **Server 3:** k3s worker + standby API pod၊ IP `192.168.11.164`။
- **Database:** API နှစ်ခုလုံးက Neon branch/database တစ်ခုတည်းကို read/write လုပ်ပါတယ်။ Standby ဆိုတာ ဒုတိယ API instance ဖြစ်ပြီး database replica မဟုတ်ပါ။

အောက်က commands တွေမှာ သင်ပေးထားတဲ့ server IP အစစ်တွေကို ထည့်ထားပါတယ်။ Release image က `tonycross23/nest-crud:1.0.0` ဖြစ်ပြီး `linux/amd64` အတွက်ပါ။ Backend server နှစ်လုံးမှာ `uname -m` စစ်လို့ `x86_64` ဖြစ်ရပါမယ်။ Docker Hub repository က လက်ရှိ public ဖြစ်ပါတယ်။

အစဉ်က **Nginx install → laptop Compose build/run → migration နဲ့ API စမ်း → Docker Hub push → GitHub push → k3s deploy → Nginx proxy ချိတ်** ဖြစ်ပါတယ်။

## 1. Server 1 — Nginx တင်ရန်

Server 1 ရဲ့ terminal/SSH မှာ run ပါ။

```sh
sudo apt update
sudo apt install -y nginx
sudo systemctl enable --now nginx
sudo nginx -t
sudo systemctl is-active nginx
hostname -I
```

Laptop browser မှာ `http://192.168.11.160` ဖွင့်ပါ။ Nginx welcome page ပေါ်ရပါမယ်။ Laptop က Server 1 ကို LAN/VPN ကနေ ဆက်သွယ်နိုင်ရပါမယ်။ UFW သုံးထားရင် Server 1 မှာ TCP `80` ကို လိုအပ်တဲ့ clients တွေအတွက် ခွင့်ပြုပါ။ Backend proxy ကို နောက်ဆုံးအဆင့်မှာ ချိတ်ပါမယ်။ [Ubuntu Nginx လမ်းညွှန်](https://ubuntu.com/server/docs/how-to/web-services/install-nginx/)

## 2. Laptop — Compose build/run လုပ်ရန်

ရှိပြီးသား project folder ထဲက terminal မှာ run ပါ။ Docker Engine နဲ့ Compose plugin လိုပါတယ်။ Linux laptop မှာ Docker Engine ရဲ့ `default` context ကို သုံးပါတယ်။

```sh
docker --context default info --format '{{.ServerVersion}}'
docker compose version
```

`.env` ရှိပြီးသားဆိုရင် မကူးရေးပါနဲ့။ အသစ်စတင်တဲ့စက်မှာပဲ `.env.example` ကနေ `.env` ဖန်တီးပါ။ Neon Console → Connect မှာ branch/database တူတဲ့ URL နှစ်ခုကို ယူပါ။

- `DATABASE_URL`: Connection pooling ဖွင့်ထားတဲ့ URL၊ hostname မှာ `-pooler` ပါပါတယ်။
- `DIRECT_URL`: Connection pooling ပိတ်ထားတဲ့ direct URL၊ migration အတွက်ပါ။
- Neon ပေးထားတဲ့ SSL နဲ့ အခြား query parameters တွေကို ထားပါ။
- `API_IMAGE=tonycross23/nest-crud:1.0.0` ထားပါ။ နောက် release မှာ version tag အသစ် သုံးပါ။
- `API_BIND_IP=127.0.0.1` နဲ့ `API_HOST_PORT=3000` က laptop ပေါ်မှာ စမ်းဖို့ပါ။

```sh
docker --context default compose config --quiet
docker --context default compose up -d
docker --context default compose ps
curl -fsS http://127.0.0.1:3000/health/live
curl -fsS http://127.0.0.1:3000/health/ready
```

`compose up -d` က `pull_policy: build` ကြောင့် source code ကနေ build လုပ်ပြီး `.env` ရဲ့ `API_IMAGE` tag နဲ့ သိမ်းပါတယ်။ API container ကိုပဲ တင်ပါတယ်။ Migration service က profile သီးသန့်ပါ။ Database URLs တွေကို runtime environment ကနေ ထည့်ပြီး image/build context ထဲ `.env` မပါပါ။

`.env` ပဲ ပြောင်းတဲ့အခါ image rebuild မလိုပါ။ Container က setting အသစ်ယူဖို့ ပြန်ဖန်တီးပါ။

```sh
docker --context default compose up -d --no-build --force-recreate api
```

`health/ready` က `200` ပြန်တာဟာ database ချိတ်လို့ရတာကို ဆိုလိုပြီး tables ဖန်တီးပြီးကြောင်း မဆိုလိုသေးပါ။ [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

## 3. Laptop — Migration နဲ့ Products API စမ်းရန်

```sh
docker --context default compose run --rm migrate
```

Migration container ရဲ့ `DATABASE_URL` ကို `DIRECT_URL` နဲ့ သတ်မှတ်ပြီး `prisma migrate deploy` run ပါတယ်။ API က pooled `DATABASE_URL` ကို ဆက်သုံးပါတယ်။ Direct URL မရှိရင် migration မစခင် ရပ်ပါတယ်။ API တက်တိုင်း migration အလိုအလျောက် မ run ပါ။

`All migrations have been successfully applied` သို့မဟုတ် pending migration မရှိကြောင်း ပြရပါမယ်။ ပြီးရင် စမ်းပါ။

```sh
curl -fsS -X POST http://127.0.0.1:3000/products \
  -H 'Content-Type: application/json' \
  -d '{"name":"Keyboard","priceCents":4599}'
curl -fsS http://127.0.0.1:3000/products
```

POST ပြန်လာတဲ့ `id` ကိုသုံးပြီး endpoint တွေ စမ်းနိုင်ပါတယ်။

- `GET /products/:id` — product တစ်ခုဖတ်ရန်။
- `PATCH /products/:id` — `name` သို့မဟုတ် `priceCents` ပြင်ရန်။
- `DELETE /products/:id` — product ဖျက်ရန်၊ အောင်မြင်ရင် HTTP `204`။
- `GET /products?limit=20&offset=0` — product စာရင်းဖတ်ရန်။

## 4. Laptop — Docker Hub သို့ push လုပ်ရန်

Docker Hub မှာ `tonycross23/nest-crud` repository ရှိရပါမယ်။

```sh
docker login --username tonycross23
docker --context default push tonycross23/nest-crud:1.0.0
```

Password မေးတဲ့အခါ **Repo Read & Write** permission ပါတဲ့ personal access token သုံးနိုင်ပါတယ်။ Token ကို command ထဲ၊ Git ထဲ၊ chat ထဲ မထည့်ပါနဲ့။ `insufficient scopes` ဖြစ်ရင် token permission စစ်ပြီး login ပြန်ဝင်ပါ။ [Docker token လမ်းညွှန်](https://docs.docker.com/security/access-tokens/personal-access-tokens/)

အစောပိုင်းက `nest-neon-crud:local` နဲ့ build လုပ်ထားရင် တစ်ကြိမ် tag ပြောင်းပြီးမှ push ပါ။

```sh
docker --context default tag nest-neon-crud:local tonycross23/nest-crud:1.0.0
```

နောက် release မှာ `.env` နဲ့ k3s manifests နှစ်ခုရဲ့ image ကို version အသစ်တူတူ ပြောင်းပါ။ သုံးနေပြီးသား release tag ကို overwrite လုပ်မယ့်အစား tag အသစ် သုံးပါ။

## 5. Laptop — Source code နဲ့ manifests ကို GitHub တင်ရန်

GitHub မှာ empty repository ဖန်တီးပါ။ အောက်က `YOUR_GITHUB_NAME` ကို ကိုယ့်နာမည်နဲ့ အစားထိုးပါ။ Docker Hub username နဲ့ တူဖို့ မလိုပါ။

```sh
git status
git remote -v
```

Laptop project မှာ Git repository မရှိသေးရင်သာ `git init -b main` လုပ်ပါ။ ရှိပြီးသား history နဲ့ remote ကို ထိန်းထားပါ။

```sh
git add .gitignore .dockerignore .env.example Dockerfile compose.yaml README.md \
  package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json src prisma deploy
git diff --cached --name-only
git ls-files -- .env neon.env
```

နောက်ဆုံး command မှာ secret ဖိုင်နာမည် မထွက်ရပါ။ `.gitignore` က `.env` နဲ့ `neon.env` ကို ချန်ထားပေမယ့် အရင်က tracked လုပ်ထားရင် Git history ထဲကနေ အလိုအလျောက် မဖယ်ပါ။

```sh
git commit -m "Configure Docker Hub image and k3s deployment"
```

`origin` မရှိသေးရင်သာ အောက်က command run ပါ။ ရှိပြီးသား remote မှန်ရင် မပြောင်းပါနဲ့။

```sh
git remote add origin https://github.com/YOUR_GITHUB_NAME/nest-crud.git
```

ပြီးရင် လက်ရှိ branch ကို push ပါ။

```sh
git push -u origin HEAD
```

## 6. Server 2 နဲ့ Server 3 — k3s deploy လုပ်ရန်

### 6.1 Backend servers နှစ်လုံး — အရင်စစ်ရန်

```sh
hostname
hostname -I
uname -m
```

Node name နှစ်ခု မတူရပါ။ နမူနာမှာ Server 2 ကို `products-primary`၊ Server 3 ကို `products-standby` လို့ သတ်မှတ်ပါတယ်။ Image နဲ့ architecture တူရပါမယ်။ k3s မှာ containerd ပါပြီးသားဖြစ်လို့ backend servers ပေါ် Docker Engine ထပ်တင်ဖို့ မလိုပါ။

Firewall မှာ worker က primary ရဲ့ TCP `6443` ကို ဆက်သွယ်နိုင်ရပါမယ်။ Default Flannel VXLAN အတွက် backend nodes အချင်းချင်း UDP `8472` နဲ့ kubelet TCP `10250` ကို ခွင့်ပြုပါ။ TCP `30300` ကို Server 1/Nginx ကနေသာ ဝင်ခွင့်ပေးပါ။ Neon PostgreSQL၊ Docker Hub နဲ့ image layer download endpoints တွေဆီ outbound ဆက်သွယ်နိုင်ရပါမယ်။ [K3s requirements](https://docs.k3s.io/installation/requirements)

### 6.2 Server 2 — Control-plane တင်ရန်

Cluster ရှိပြီးသားဆိုရင် install ထပ်မလုပ်ပါနဲ့။ အောက်က command က Server 2 (`192.168.11.201`) မှာ cluster အသစ်တင်ဖို့ပါ။

```sh
curl -sfL https://get.k3s.io -o /tmp/install-k3s.sh
sudo sh /tmp/install-k3s.sh server \
  --node-name products-primary \
  --node-ip 192.168.11.201 \
  --disable traefik
sudo kubectl get nodes -o wide
```

Worker join token က Server 2 ရဲ့ `/var/lib/rancher/k3s/server/node-token` မှာ ရှိပါတယ်။ အဲဒီ token ကို လုံခြုံတဲ့နည်းနဲ့ Server 3 ဆီ ကူးပါ။ Git/chat ထဲ မထည့်ပါနဲ့။ [K3s quick-start](https://docs.k3s.io/quick-start)

### 6.3 Server 3 — Worker တင်ရန်

Server 3 မှာ root-only token ဖိုင်ဖန်တီးပြီး Server 2 ရဲ့ node token ကို editor ထဲမှာ ထည့်ပါ။

```sh
sudo install -d -m 0755 /etc/rancher/k3s
sudo install -m 0600 /dev/null /etc/rancher/k3s/join-token
sudoedit /etc/rancher/k3s/join-token
curl -sfL https://get.k3s.io -o /tmp/install-k3s.sh
sudo env K3S_URL=https://192.168.11.201:6443 \
  K3S_TOKEN_FILE=/etc/rancher/k3s/join-token \
  sh /tmp/install-k3s.sh agent \
  --node-name products-standby \
  --node-ip 192.168.11.164
```

### 6.4 Server 2 — Project ကူးပြီး nodes သတ်မှတ်ရန်

GitHub URL အစစ်နဲ့ clone ပါ။ Server 2 မှာ `git` မရှိသေးရင် package manager နဲ့ တင်ပါ။

```sh
git clone https://github.com/YOUR_GITHUB_NAME/nest-crud.git
cd nest-crud
sudo kubectl get nodes -o wide
sudo kubectl label nodes products-primary products-standby products-api=enabled --overwrite
```

Node နှစ်လုံး `Ready` ဖြစ်ရပါမယ်။ ရှိပြီးသား cluster ဆိုရင် node name အစစ်တွေကို သုံးပါ။ DaemonSet က ဒီ label ပါတဲ့ node တစ်လုံးစီမှာ API pod တစ်ခု run ပါမယ်။

### 6.5 Server 2 — Neon Secret ဖန်တီးရန်

Repository အပြင်ဘက် `~/neon.env` မှာ laptop မှာ စမ်းပြီးသား `DATABASE_URL` နဲ့ `DIRECT_URL` နှစ်ကြောင်းကို ထည့်ပါ။ URL တန်ဖိုးတွေကို shell command argument အဖြစ် မထည့်ပါနဲ့။

```sh
install -m 0600 /dev/null "$HOME/neon.env"
nano "$HOME/neon.env"
sudo kubectl create secret generic products-db --from-env-file="$HOME/neon.env"
sudo kubectl get secret products-db
```

Secret နဲ့ workloads တွေကို default namespace မှာ သုံးထားပါတယ်။ `kubectl get secret ... -o yaml` နဲ့ credentials ကို output မထုတ်ပါနဲ့။ လက်ရှိ image က public ဖြစ်လို့ Docker Hub pull secret မလိုပါ။ Private ပြောင်းရင် registry pull secret နဲ့ pod `imagePullSecrets` လိုပါတယ်။

### 6.6 Server 2 — Migration ပြီးမှ API တင်ရန်

Cloned project folder မှာ run ပါ။ Laptop မှာ run ပြီးသား migration ဆိုရင်လည်း pending အသစ်မရှိကြောင်း စစ်ပြီး ပြီးသွားပါမယ်။

```sh
sudo kubectl apply -f deploy/k8s/migrate.yaml
sudo kubectl wait --for=condition=complete job/products-migrate --timeout=180s
sudo kubectl apply -f deploy/k8s/api.yaml
sudo kubectl rollout status daemonset/products-api --timeout=180s
sudo kubectl get pods -l app=products-api -o wide
sudo kubectl get service products-api
```

API pod နှစ်ခု `Running`၊ `READY 1/1` ဖြစ်ပြီး node တစ်လုံးစီမှာ တစ်ခုရှိရပါမယ်။ Job က Secret ရဲ့ `DIRECT_URL` ကို migration `DATABASE_URL` အဖြစ် သုံးပါတယ်။ API pod တွေက pooled `DATABASE_URL` ကိုပဲ သုံးပါတယ်။ နှစ်ခုလုံး `tonycross23/nest-crud:1.0.0` ကို Docker Hub က pull လုပ်ပါတယ်။

နောက် release မှာ manifests နှစ်ခုရဲ့ image tag ကို အတူပြောင်းပါ။ ပြီးသွားတဲ့ migration Job အဟောင်းကိုသာ ဖယ်ပြီး Job အသစ် apply လုပ်ပါ။ Migration အောင်မြင်ပြီးမှ API rollout လုပ်ပါ။

## 7. Server 1 — Nginx ကို NodePort 30300 နဲ့ ချိတ်ရန်

Server 1 ဆီ `deploy/nginx/default.conf` ကို ကူးပါ၊ သို့မဟုတ် GitHub က project ကို clone လုပ်ပါ။ ဖိုင်ထဲမှာ primary `192.168.11.201:30300` နဲ့ standby `192.168.11.164:30300` ကို သတ်မှတ်ပြီးပါပြီ။

Server 1 က backend နှစ်လုံးစလုံးကို အရင်ခေါ်စမ်းပါ။

```sh
curl -fsS http://192.168.11.201:30300/health/ready
curl -fsS http://192.168.11.164:30300/health/ready
```

နှစ်ခုလုံး `200` ပြန်ရပြီး `instance` က node name မတူရပါမယ်။ `externalTrafficPolicy: Local` ကြောင့် node တစ်လုံးစီက သူ့ ready API pod ဆီပဲ ပို့ပါတယ်။ ပြီးရင် Server 1 ရဲ့ project folder မှာ run ပါ။

```sh
sudo install -m 0644 deploy/nginx/default.conf /etc/nginx/conf.d/products-api.conf
```

အသစ်တင်ထားတဲ့ Ubuntu/Debian default site symlink ရှိနေသေးရင် default server နှစ်ခု မဖြစ်အောင် ဖယ်ပါ။ မူလ config ဖိုင်ကို မဖျက်ပါ။

```sh
if [ -L /etc/nginx/sites-enabled/default ]; then
  sudo unlink /etc/nginx/sites-enabled/default
fi
sudo nginx -t
sudo systemctl reload nginx
```

Laptop မှာ Server 1 IP အစစ်နဲ့ စမ်းပါ။

```sh
curl -fsS http://192.168.11.160/health/ready
curl -fsS http://192.168.11.160/products
```

ပုံမှန် primary ဆီ ပို့ပြီး connect error၊ timeout နဲ့ သတ်မှတ်ထားတဲ့ upstream errors တွေမှာ standby ဆီ ပြောင်းပို့ပါတယ်။ Nginx က health URL ကို အချိန်မှန် probe လုပ်နေတာမဟုတ်ဘဲ request failure တွေကနေ သိတာပါ။ [Nginx upstream backup](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#server)

Primary API မရတဲ့အခြေအနေကို စမ်းဖို့ Server 2 မှာ label ဖြုတ်ပြီး primary pod ကို ခဏရပ်နိုင်ပါတယ်။ Control-plane က ဆက် run နေပါတယ်။

```sh
sudo kubectl label node products-primary products-api-
sudo kubectl get pods -l app=products-api -o wide
```

Primary ပေါ်က API pod ပျောက်သွားပြီးနောက် laptop က `/health/ready` ထပ်ခေါ်ရင် standby instance ပြရပါမယ်။ ပြီးရင် Server 2 မှာ label ပြန်ထည့်ပါ။

```sh
sudo kubectl label node products-primary products-api=enabled
sudo kubectl rollout status daemonset/products-api --timeout=180s
```

Failure cache ကြောင့် primary ပြန်ကောင်းပြီးနောက် ၁၀ စက္ကန့်အထိ standby ဆီ ဆက်ပို့နိုင်ပါတယ်။ Upstream ဆီ ပို့ပြီးသား POST/PATCH ကို ပုံမှန်အားဖြင့် ပြန်မပို့တဲ့အတွက် failover အချိန် in-flight request တချို့ error ပြန်နိုင်ပါတယ်။

Nginx တစ်လုံး၊ control-plane တစ်လုံးစီသာ ရှိပါတယ်။ Control-plane စက်ပျက်ရင် management/scheduling ရပ်ပြီး worker ပေါ်က ရှိပြီးသား API နဲ့ networking ဆက်ကောင်းနေမှ service ဆက်ပေးနိုင်ပါတယ်။ API မှာ authentication မပါသေးလို့ လက်ရှိအသုံးပြုမှုကို LAN/VPN အတွင်းထားပါ။ Internet ကနေ ခေါ်မယ်ဆိုရင် routing၊ domain၊ HTTPS နဲ့ API access control ကို ဆက်ပြင်ရပါမယ်။

## Build နဲ့ connection ပြဿနာ စစ်ရန်

- `proxyconnect ... 127.0.0.1:12334 ... connection refused`: Docker Desktop က မရနိုင်တဲ့ local proxy ကို သုံးနေတာ ဖြစ်နိုင်ပါတယ်။ ဒီ project မှာ Linux Docker Engine ကို `--context default` နဲ့ ရွေးထားပါတယ်။ Engine နဲ့ Desktop မှာ images/containers သီးခြားရှိပါတယ်။
- Debian download timeout: Dockerfile က Debian စာရင်းဝင် `https://mirror.sg.gs` mirror ကို သုံးပြီး TLS certificate နဲ့ package signature verification ကို ဆက်ဖွင့်ထားပါတယ်။ CA bundle ကို official Node image ကနေ ကူးထားပါတယ်။
- Migration `EACCES /app/prisma/schema.prisma`: Runtime files ကို `--chown=node:node` နဲ့ ကူးထားတဲ့ image အသစ် သုံးပါ။ Container က non-root user နဲ့ပဲ run ပါတယ်။
- `health/ready` က `503`: Database ချိတ်မရတာပါ။ `.env` ပြောင်းပြီး container recreate လုပ်ထားမထား၊ provider/host၊ SSL နဲ့ network ကို စစ်ပါ။ URL/password ပါတဲ့ logs မမျှဝေပါနဲ့။
- `ImagePullBackOff`: Image name/tag၊ node architecture၊ Docker Hub ချိတ်ဆက်မှုနဲ့ private image pull secret ကို စစ်ပါ။
