# Hosting Resume Forge

Three separate Terraform setups. Each works without the others, so pick one.

| Folder | What you get | Rough cost a month |
| --- | --- | --- |
| `self-host/` | The containers on a computer you own | Nothing |
| `aws/` | One server running the containers, with its own HTTPS certificate | $35 |
| `cloud-run/` | Google Cloud Run, with the documents service sealed off as its own service | $100 |

Costs are list-price estimates for the default region, before AI and Supabase. Check them before you start.

**What has been tried:** `self-host/` has been run for real on a Mac. `cloud-run/` and `aws/` pass their tests, but
nobody has deployed them yet.

The backend has to run as exactly one copy, because tailoring runs inside it after it has answered. That's why Cloud Run
keeps one copy on all the time, which is most of its cost, and why every update briefly interrupts work in progress.

## Self-hosting

Run this on the computer that will host the site. It needs Docker with buildx, Terraform, and Linux 5.13 or later (or
Docker Desktop). The first build takes about 15 minutes.

```bash
cd infra/self-host
terraform init
terraform apply
```

With no settings, that's a trial at http://localhost:8080 with the made-up person, Alex. If `docker compose` is already
using port 8080, stop it first. The two keep separate data.

To let other people in, set up Google sign-in as in the main README, copy `terraform.tfvars.example` to
`terraform.tfvars`, fill it in and apply again. The site then answers only to the name in `site_url`, and something in
front has to add HTTPS and pass that name on. For example:

- **Only your own devices:** `tailscale serve --bg 8080`, with `site_url` set to the computer's `https://….ts.net` name.
- **Anyone:** a Cloudflare Tunnel from your domain to `http://localhost:8080`.

Neither has been tried yet.

Back up the data:

```bash
docker exec resume-forge-db pg_dump -U postgres postgres > backup.sql
```

`terraform destroy` refuses to run while the database is here, because it would delete everyone's resumes. To do it on
purpose, remove the `prevent_destroy` line in `main.tf` first. The same goes for setting `database_url` later, which also
removes this database. Back it up and move the data first.

Terraform saves this setup's passwords and keys in `terraform.tfstate`. Git ignores it. Keep it private.

## Before either cloud

1. Do the Supabase and Google steps under "Turn on Google sign-in" in the main README. Keep the session pooler address
   for `database_url`.
2. Get the images. The **Publish images** workflow builds them on every push to `main`, and can be started by hand once
   it's on `main`. Check on GitHub that all three packages are public.
3. Copy `terraform.tfvars.example` to `terraform.tfvars` and fill it in. `image_tag` is the full commit id the workflow ran on.

Then sign in to the cloud and run `terraform init` and `terraform apply` in its folder. Afterwards, add the
`sign_in_redirect` address it prints to Supabase's redirect addresses, and set Supabase's Site URL to `site_url`.

- **Updating:** change `image_tag` and apply again. The database is updated as the backend starts.
- **Changing a secret:** change it and raise `secrets_version` by one.
- **Secrets** go from `terraform.tfvars` to the cloud's own secret store. They're never saved in Terraform's state.

## AWS

Sign in with the AWS CLI. You need a domain name. After the first apply, point its A record at `ip_address`, or set
`route53_zone_id` and Terraform does it. The certificate arrives a few minutes after the name works.

Every change of version or setting replaces the server. The address stays, and the site is down for a few minutes. Let's
Encrypt allows five certificates a week for one name, so don't do it more often than that.

If the site doesn't come up, use the `open_a_shell` command (it needs the Session Manager plugin) and read
`/var/log/cloud-init-output.log`.

## Google Cloud Run

Sign in with `gcloud auth application-default login`. Use a project with billing on and nothing else in it, because
anything on this project's network can call the documents service.

**Try the documents service first.** It needs Landlock, the Linux feature that confines LaTeX, and Google doesn't say
whether Cloud Run has it. If it doesn't, the service refuses to start and this command fails. Use AWS or self-hosting then.

```bash
terraform apply -target=google_cloud_run_v2_service.documents
```

If that works, run `terraform apply` for the rest. The site's service gives two of its containers half a processor each.
Google's own example does that, but its rules can be read as not allowing it here. If Google refuses, change both
`500m` values in `main.tf` to `1000m`, which adds about $47 a month. The address is a `run.app` one until you connect a domain and set `site_url`.

## Checking a change

This needs no accounts and creates nothing:

```bash
terraform fmt -check -recursive infra
cd infra/aws && terraform init -backend=false && terraform validate && terraform test
```
