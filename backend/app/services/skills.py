"""Names of tools and skills, with the other ways people write them. The first name is the usual one."""

import re

_NAMES = """
Python; Java; JavaScript|JS|ECMAScript; TypeScript|TS; Go|Golang; Rust; C++|CPP; C#|C Sharp; Ruby; PHP; Swift; Kotlin
Scala; Perl; R; MATLAB; Julia; Elixir; Haskell; Objective-C; Bash|Shell scripting; PowerShell; SQL; NoSQL; HTML|HTML5
CSS|CSS3; Sass|SCSS; React|React.js|ReactJS; Next.js|NextJS; Vue|Vue.js|VueJS; Angular|AngularJS; Svelte; jQuery
Redux; Tailwind|Tailwind CSS; Node.js|NodeJS|Node; Express|Express.js; NestJS; Deno; Django; Flask; FastAPI
Spring|Spring Boot; Ruby on Rails|Rails; Laravel; .NET|ASP.NET|dotnet; React Native; Flutter; GraphQL; REST|RESTful|REST API|REST APIs
gRPC; WebSockets|WebSocket; Microservices|Microservice; Kafka|Apache Kafka; RabbitMQ; Celery; Redis; PostgreSQL|Postgres
MySQL; MariaDB; SQLite; MongoDB|Mongo; Cassandra; DynamoDB; Elasticsearch|Elastic Search; Neo4j; Oracle; SQL Server|MSSQL
Snowflake; BigQuery; Redshift; Databricks; Spark|Apache Spark|PySpark; Hadoop; Airflow|Apache Airflow; dbt; Flink; ETL
AWS|Amazon Web Services; Azure|Microsoft Azure; GCP|Google Cloud|Google Cloud Platform; Lambda|AWS Lambda; EC2; S3
Docker; Kubernetes|K8s; Helm; Terraform; Ansible; CloudFormation; Pulumi; Jenkins; GitHub Actions; GitLab CI; CircleCI
CI/CD|CICD|continuous integration|continuous delivery; Git; GitHub; GitLab; Linux; Unix; Nginx; Serverless; DevOps; SRE
Prometheus; Grafana; Datadog; Splunk; New Relic; OpenTelemetry; Sentry; Machine learning|ML; Deep learning; NLP|natural language processing
Computer vision; LLM|LLMs|large language models; Generative AI|GenAI; RAG; MLOps; PyTorch; TensorFlow; Keras
scikit-learn|sklearn; Pandas; NumPy; Jupyter; LangChain; Hugging Face|HuggingFace; Tableau; Power BI|PowerBI; Looker
Excel|Microsoft Excel; Figma; Sketch; Photoshop|Adobe Photoshop; Illustrator; Jira; Confluence; Salesforce; SAP; HubSpot
Google Analytics; SEO; A/B testing; Agile; Scrum; Kanban; TDD|test-driven development; Unit testing|unit tests; Selenium
Cypress; Playwright; Jest; Pytest; JUnit; Postman; OAuth|OAuth2|OAuth 2.0; SAML; SSO|single sign-on; HIPAA; GDPR; SOC 2|SOC2; PCI|PCI DSS
Accessibility|WCAG; Data analysis|data analytics; Data modeling|data modelling; Data engineering; Data visualization|data visualisation
Statistics; Forecasting; Financial modeling|financial modelling; Budgeting; Accounting; Bookkeeping; QuickBooks; GAAP; IFRS
Project management; Product management; Stakeholder management; Program management; Change management; Risk management
Customer service; Customer success; Account management; Recruiting; Onboarding; Copywriting; Content strategy
Social media; Email marketing; CRM; Procurement; Supply chain; Logistics; Lean; Six Sigma; PMP; CPA; System design|systems design
Distributed systems; Event-driven|event driven; Caching; Load balancing; Networking; Security; Cybersecurity; Penetration testing
"""
# Everyday words when written in lower case, so they only count with a capital letter.
CASE_MATTERS = {"Go", "R", "Rust", "Swift", "Express", "Spring", "Rails", "Oracle", "Node", "Lean", "Excel", "Sketch", "Helm",
                "Spark", "Lambda", "Julia", "Jest", "Flask", "REST", "TS", "JS", "ML", "Unix", "Celery", "Elastic Search"}

ALIASES: dict[str, list[str]] = {}
for _group in re.split(r"[;\n]", _NAMES):
    if _group.strip():
        _names = [name.strip() for name in _group.split("|")]
        ALIASES[_names[0]] = _names
CANONICAL = {alias.lower(): name for name, names in ALIASES.items() for alias in names}


def pattern(term: str) -> re.Pattern[str]:
    flags = 0 if term in CASE_MATTERS else re.IGNORECASE
    return re.compile(rf"(?<![\w+#.]){re.escape(term)}(?![\w+#]|\.\w)", flags)


_PATTERNS = {name: [(alias, pattern(alias)) for alias in names] for name, names in ALIASES.items()}


def find(text: str) -> dict[str, str]:
    """Skills mentioned in the text, mapped to how they were written there."""
    found = {}
    for name, patterns in _PATTERNS.items():
        for _, regex in patterns:
            if match := regex.search(text):
                found[name] = match[0]
                break
    return found


def mentions(text: str, term: str) -> bool:
    """Whether the text shows this term, however it is written. `a|b` means either one."""
    for option in term.split("|"):
        option = option.strip()
        name = CANONICAL.get(option.lower())
        if name:
            if any(regex.search(text) for _, regex in _PATTERNS[name]):
                return True
        elif option and re.search(rf"(?<!\w){re.escape(option.lower())}(?:s|es|ing|ed)?(?!\w)", text.lower()):
            return True
    return False
