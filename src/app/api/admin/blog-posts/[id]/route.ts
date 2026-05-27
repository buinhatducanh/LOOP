import { handleError, ok } from "@/lib/api/response";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/permissions";
import { createAuditLog } from "@/lib/auth/audit";

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  content: z.string().optional(),
  excerpt: z.string().optional(),
  coverImage: z.string().optional().nullable(),
  seoTitle: z.string().optional().nullable(),
  seoDesc: z.string().optional().nullable(),   // schema field is seoDesc, accept seoDescription for compat
  seoDescription: z.string().optional().nullable(),
  status: z.enum(["draft", "published", "archived"]).optional(),
  authorId: z.string().optional(),
  publishedAt: z.string().transform(s => new Date(s)).optional().nullable(),
  videoUrl: z.string().optional().nullable(),
  canonicalUrl: z.string().optional().nullable(),
  backlinks: z.string().optional().nullable(), // JSON string [{url, label}]
  tagIds: z.array(z.string()).optional(),     // Replace all tags with these IDs
  // i18n fields
  titleEn: z.string().optional().nullable(),
  titleJa: z.string().optional().nullable(),
  titleKo: z.string().optional().nullable(),
  titleZh: z.string().optional().nullable(),
  contentEn: z.string().optional().nullable(),
  contentJa: z.string().optional().nullable(),
  contentKo: z.string().optional().nullable(),
  contentZh: z.string().optional().nullable(),
  excerptEn: z.string().optional().nullable(),
  excerptJa: z.string().optional().nullable(),
  excerptKo: z.string().optional().nullable(),
  excerptZh: z.string().optional().nullable(),
  seoTitleEn: z.string().optional().nullable(),
  seoTitleJa: z.string().optional().nullable(),
  seoTitleKo: z.string().optional().nullable(),
  seoTitleZh: z.string().optional().nullable(),
  seoDescEn: z.string().optional().nullable(),
  seoDescJa: z.string().optional().nullable(),
  seoDescKo: z.string().optional().nullable(),
  seoDescZh: z.string().optional().nullable(),
});

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("blog-posts", "read");
    const { id } = await params;
    const data = await prisma.blogPost.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, orderNumber: true, customerName: true } },
        author: { select: { id: true, name: true } },
        tags: { include: { tag: true } },
      },
    });
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("blog-posts", "update");
    const { id } = await params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });

    const data = parsed.data;

    // Normalise seoDescription → seoDesc
    if (data.seoDescription !== undefined) {
      data.seoDesc = data.seoDescription;
      delete data.seoDescription;
    }

    // Handle tagIds separately (relation write)
    const { tagIds, ...postData } = data;

    const updated = await prisma.blogPost.update({
      where: { id },
      data: {
        ...postData,
        ...(tagIds !== undefined ? {
          tags: {
            deleteMany: {},
            ...(tagIds.length > 0 ? { create: tagIds.map((tagId: string) => ({ tagId })) } : {}),
          },
        } : {}),
      },
    });
    await createAuditLog({
      userId: session.userId,
      action: "update",
      resource: "blog-posts",
      resourceId: id,
      newValues: postData,
    });
    return NextResponse.json({ data: updated });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("blog-posts", "delete");
    const { id } = await params;
    await prisma.blogPost.delete({ where: { id } });
    await createAuditLog({ userId: session.userId, action: "delete", resource: "blog-posts", resourceId: id });
    return ok({ success: true });
  } catch (error) {
    return handleError(error);
  }
}
