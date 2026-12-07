--
-- PostgreSQL database dump
--

\restrict bRdknZ3HTFUtoDOJtegFzqtWMxhkWrdG4etT7tRg7GIHtVaARurhA0BuBOTykBX

-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


ALTER TABLE public.alembic_version OWNER TO postgres;

--
-- Name: crop_recommendations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.crop_recommendations (
    recommendation_id integer NOT NULL,
    field_name character varying(100) NOT NULL,
    soil_type character varying(50) NOT NULL,
    season character varying(20) NOT NULL,
    nitrogen double precision NOT NULL,
    phosphorus double precision NOT NULL,
    potassium double precision NOT NULL,
    ph double precision NOT NULL,
    organic_matter double precision NOT NULL,
    moisture double precision NOT NULL,
    crops json NOT NULL,
    created_at timestamp without time zone
);


ALTER TABLE public.crop_recommendations OWNER TO postgres;

--
-- Name: crop_recommendations_recommendation_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.crop_recommendations_recommendation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.crop_recommendations_recommendation_id_seq OWNER TO postgres;

--
-- Name: crop_recommendations_recommendation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.crop_recommendations_recommendation_id_seq OWNED BY public.crop_recommendations.recommendation_id;


--
-- Name: soil_images; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.soil_images (
    image_id integer NOT NULL,
    soil_id integer,
    image_name character varying(255) NOT NULL,
    image_path text NOT NULL,
    processed_image_path text,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    original_filename character varying(255),
    width integer,
    height integer,
    processing_status character varying(50)
);


ALTER TABLE public.soil_images OWNER TO postgres;

--
-- Name: soil_images_image_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.soil_images_image_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.soil_images_image_id_seq OWNER TO postgres;

--
-- Name: soil_images_image_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.soil_images_image_id_seq OWNED BY public.soil_images.image_id;


--
-- Name: soil_records; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.soil_records (
    id integer NOT NULL,
    sample_code character varying(100) NOT NULL,
    nitrogen double precision NOT NULL,
    phosphorus double precision NOT NULL,
    potassium double precision NOT NULL,
    ph double precision NOT NULL,
    organic_matter double precision NOT NULL,
    moisture double precision NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    farm_field character varying(255)
);


ALTER TABLE public.soil_records OWNER TO postgres;

--
-- Name: soil_records_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.soil_records_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.soil_records_id_seq OWNER TO postgres;

--
-- Name: soil_records_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.soil_records_id_seq OWNED BY public.soil_records.id;


--
-- Name: soil_tests; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.soil_tests (
    soil_id integer NOT NULL,
    field_name character varying(100) NOT NULL,
    nitrogen double precision NOT NULL,
    phosphorus double precision NOT NULL,
    potassium double precision NOT NULL,
    ph double precision NOT NULL,
    organic_matter double precision NOT NULL,
    moisture double precision NOT NULL,
    created_at timestamp without time zone
);


ALTER TABLE public.soil_tests OWNER TO postgres;

--
-- Name: soil_tests_soil_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.soil_tests_soil_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.soil_tests_soil_id_seq OWNER TO postgres;

--
-- Name: soil_tests_soil_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.soil_tests_soil_id_seq OWNED BY public.soil_tests.soil_id;


--
-- Name: crop_recommendations recommendation_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.crop_recommendations ALTER COLUMN recommendation_id SET DEFAULT nextval('public.crop_recommendations_recommendation_id_seq'::regclass);


--
-- Name: soil_images image_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_images ALTER COLUMN image_id SET DEFAULT nextval('public.soil_images_image_id_seq'::regclass);


--
-- Name: soil_records id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_records ALTER COLUMN id SET DEFAULT nextval('public.soil_records_id_seq'::regclass);


--
-- Name: soil_tests soil_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_tests ALTER COLUMN soil_id SET DEFAULT nextval('public.soil_tests_soil_id_seq'::regclass);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: crop_recommendations crop_recommendations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.crop_recommendations
    ADD CONSTRAINT crop_recommendations_pkey PRIMARY KEY (recommendation_id);


--
-- Name: soil_images soil_images_image_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_images
    ADD CONSTRAINT soil_images_image_name_key UNIQUE (image_name);


--
-- Name: soil_images soil_images_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_images
    ADD CONSTRAINT soil_images_pkey PRIMARY KEY (image_id);


--
-- Name: soil_records soil_records_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_records
    ADD CONSTRAINT soil_records_pkey PRIMARY KEY (id);


--
-- Name: soil_records soil_records_sample_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_records
    ADD CONSTRAINT soil_records_sample_code_key UNIQUE (sample_code);


--
-- Name: soil_tests soil_tests_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_tests
    ADD CONSTRAINT soil_tests_pkey PRIMARY KEY (soil_id);


--
-- Name: ix_soil_records_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_soil_records_id ON public.soil_records USING btree (id);


--
-- Name: soil_images soil_images_soil_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.soil_images
    ADD CONSTRAINT soil_images_soil_id_fkey FOREIGN KEY (soil_id) REFERENCES public.soil_records(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict bRdknZ3HTFUtoDOJtegFzqtWMxhkWrdG4etT7tRg7GIHtVaARurhA0BuBOTykBX

